import { onCall, HttpsError } from "firebase-functions/v2/https";
import type { VertexAI } from "@google-cloud/vertexai";
import { runAI, runAIStructured } from "./ai-core/execute";
import { isInsufficientCredits, outOfCreditsError } from "./ai-core/billing-source";
import { releaseReservation, reserveCredits, settleReservation } from "./billing/credits";
import { buildPostPrompt, maxOutputTokensFor, NOT_A_POST_MESSAGE, parsePostRequest, POST_RESULT_SPEC } from "./editor/post-prompt";
import { buildImagePrompt, parseImagePrompt } from "./editor/image-prompt";
import { costMicroUsd, creditsFor, microUsdToCredits, PRICE_VERSION } from "./ai-core/pricing";
import { consumeDailyQuota, recordUsage } from "./ai-core/usage";
import { errorMessage } from "./ai-core/redact";
import { ensureWorkspace } from "./autopilot/workspace";
import { randomUUID } from "crypto";

// Editor AI features are metered (usage records + daily caps). Text is not charged: it runs on LinkedLoom while the workspace has
// credits, then on its default key; with neither it stops (ai-core/billing-source.ts). Images are charged credits (below).
const EDITOR_TEXT_MODEL = { provider: "gemini" as const, model: "gemini-3.5-flash-lite" };
const IMAGE_MODEL = "gemini-2.5-flash-image";
const TEXT_DAILY_CAP = Number(process.env.EDITOR_TEXT_DAILY_CAP || 100);
/** Worst case for one image, used to hold credits before the call: a long prompt plus a reference image in, a full-size image out. */
const IMAGE_RESERVE_CREDITS = creditsFor(IMAGE_MODEL, { inputTokens: 3000, outputTokens: 2000 });
const IMAGE_DAILY_CAP = Number(process.env.EDITOR_IMAGE_DAILY_CAP || 30);

const textCap = {
    bucket: "editor.text",
    cap: TEXT_DAILY_CAP,
    message: `You've reached today's limit of ${TEXT_DAILY_CAP} AI text generations. Try again tomorrow.`,
};

// Lazy: Vertex AI is heavy to load and only needed for image generation.
let imageModelInstance: ReturnType<VertexAI["getGenerativeModel"]> | undefined;
const getImageModel = () => {
    if (!imageModelInstance) {
        const { VertexAI: Vertex } = require("@google-cloud/vertexai") as typeof import("@google-cloud/vertexai");
        imageModelInstance = new Vertex({
            project: process.env.PROJECT_ID || "linkedloom",
            location: "us-central1",
        }).getGenerativeModel({ model: IMAGE_MODEL });
    }
    return imageModelInstance;
};

async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    maxRetries = 3,
    initialDelayMs = 2000
): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error: any) {
            lastError = error;
            const isRateLimited =
                error?.code === 429 ||
                error?.status === "RESOURCE_EXHAUSTED" ||
                error?.message?.includes("429");

            if (!isRateLimited || attempt === maxRetries) {
                throw error;
            }

            const delay = initialDelayMs * Math.pow(2, attempt);
            console.warn(`Rate limited (429). Retrying in ${delay}ms... (attempt ${attempt + 1}/${maxRetries})`);
            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }
    throw lastError;
}

export const generateImage = onCall(
    async (request) => {
        if (!request.auth) {
            throw new HttpsError(
                "unauthenticated",
                "User must be logged in."
            );
        }

        const { prompt, referenceImage } = request.data;

        if (!prompt || typeof prompt !== "string") {
            throw new HttpsError(
                "invalid-argument",
                "Prompt is required."
            );
        }

        const uid = request.auth.uid;
        const workspaceId = await ensureWorkspace(uid);
        await consumeDailyQuota(
            workspaceId,
            "editor.image",
            IMAGE_DAILY_CAP,
            `You've reached today's limit of ${IMAGE_DAILY_CAP} AI images. Try again tomorrow.`
        );
        const idempotencyKey = randomUUID();
        // Images are made on LinkedLoom's own Google Cloud project, so they always cost credits (a user's key can't pay for them).
        // Hold the worst case first; settle the real cost after, release it if the image fails.
        let reservationId: string;
        try {
            reservationId = await reserveCredits(workspaceId, { amount: IMAGE_RESERVE_CREDITS, idempotencyKey, feature: "editor.generateImage" });
        } catch (error) {
            if (isInsufficientCredits(error)) throw outOfCreditsError({ images: true });
            throw error;
        }
        const usageBase = {
            feature: "editor.generateImage",
            uid,
            provider: "gemini" as const,
            model: IMAGE_MODEL,
            billingMode: "managed" as const,
            reservationId,
            priceVersion: PRICE_VERSION,
        };

        try {
            const parts: any[] = [{ text: prompt }];

            if (referenceImage && typeof referenceImage === "string") {
                // Remove data:image/...;base64, prefix if present
                const base64Data = referenceImage.replace(/^data:image\/\w+;base64,/, "");
                parts.push({
                    inlineData: {
                        mimeType: "image/png", // Defaulting to png, should ideally be dynamic
                        data: base64Data,
                    },
                });
            }

            const result = await retryWithBackoff(() =>
                getImageModel().generateContent({
                    contents: [{
                        role: "user",
                        parts: parts,
                    }],
                    // Add "as any" to bypass the outdated TypeScript interface
                    generationConfig: {
                        responseModalities: ["IMAGE"],
                    } as any,
                })
            );

            const response = await result.response;
            const base64Image = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

            if (!base64Image) {
                throw new Error("No image data returned.");
            }

            const usage = {
                inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
                outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
            };
            const cost = costMicroUsd(IMAGE_MODEL, usage);
            const credits = await settleReservation(workspaceId, reservationId, microUsdToCredits(cost));
            await recordUsage(workspaceId, idempotencyKey, {
                ...usageBase,
                usage,
                costMicroUsd: cost,
                credits,
                status: "ok",
            });

            return { imageUrl: `data:image/png;base64,${base64Image}` };
        } catch (error: any) {
            console.error("Image Generation Error:", errorMessage(error));

            const isRateLimited =
                error?.code === 429 ||
                error?.status === "RESOURCE_EXHAUSTED" ||
                error?.message?.includes("429");

            await releaseReservation(workspaceId, reservationId, "failed").catch(() => undefined);
            await recordUsage(workspaceId, idempotencyKey, {
                ...usageBase,
                usage: { inputTokens: 0, outputTokens: 0 },
                costMicroUsd: 0,
                credits: 0,
                status: "failed",
                error: errorMessage(error),
            });

            throw new HttpsError(
                isRateLimited ? "resource-exhausted" : "internal",
                isRateLimited ?
                    "Rate limit exceeded. Please wait a moment and try again." :
                    "Failed to generate image."
            );
        }
    }
);

export const enhanceImagePrompt = onCall(
    async (request) => {
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "User must be logged in.");
        }

        // Rules + fencing live in editor/image-prompt.ts (unit-tested there).
        const parsed = parseImagePrompt(request.data);
        if (!parsed.ok) throw new HttpsError("invalid-argument", parsed.message);

        const uid = request.auth.uid;
        const workspaceId = await ensureWorkspace(uid);
        const result = await runAI(
            { workspaceId, uid, feature: "editor.enhanceImagePrompt", managedModel: EDITOR_TEXT_MODEL, billing: "auto", chargeCredits: false, dailyCap: textCap },
            { ...buildImagePrompt(parsed.text), maxOutputTokens: 512 }
        );

        return { enhancedPrompt: result.text.trim() };
    }
);

/**
 * The editor's "Write with AI": validates the request, runs the metered model call, refuses non-posts.
 * Shared by the `generatePost` callable and Ask LinkedLoom's draft tool so both keep the same limits and daily cap.
 */
export async function generatePostForUser(uid: string, data: unknown): Promise<{ content: string }> {
    // Validation, prompt and refusal rules live in editor/post-prompt.ts (unit-tested there).
    const parsed = parsePostRequest(data);
    if (!parsed.ok) throw new HttpsError("invalid-argument", parsed.message);
    const req = parsed.request;

    const workspaceId = await ensureWorkspace(uid);
    const { system, prompt } = buildPostPrompt(req);

    const result = await runAIStructured(
        {
            workspaceId,
            uid,
            feature: req.mode === "rephrase" ? "editor.rephrasePost" : "editor.generatePost",
            managedModel: EDITOR_TEXT_MODEL,
            billing: "auto",
            chargeCredits: false,
            dailyCap: textCap,
        },
        { system, prompt, maxOutputTokens: maxOutputTokensFor(req) },
        POST_RESULT_SPEC
    );

    // The model's own `reason` is never shown: it's model-written text.
    if (result.data.kind === "not_a_post") throw new HttpsError("failed-precondition", NOT_A_POST_MESSAGE[req.mode]);
    const content = result.data.post.trim();
    if (!content) throw new HttpsError("internal", "The AI returned an unexpected response. Please try again.", { kind: "bad_output" });

    return { content };
}

export const generatePost = onCall(
    async (request) => {
        if (!request.auth) {
            throw new HttpsError(
                "unauthenticated",
                "User must be logged in."
            );
        }
        return generatePostForUser(request.auth.uid, request.data);
    }
);
