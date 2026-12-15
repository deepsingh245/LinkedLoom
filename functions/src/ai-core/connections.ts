import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { ensureWorkspace, personasRef, writeAudit } from "../autopilot/workspace";
import { parse, requireUid } from "../shared/callable";
import { connectionSecretsRef, connectionsRef, isByokProviderEnabled, type AIConnectionDoc } from "./connections-store";
import { getProvider } from "./providers";
import { errorMessage, keyHint } from "./redact";
import { getSecretStore } from "./secret-store";
import { PROVIDERS, ProviderError } from "./types";
import { enforceRateLimit } from "../shared/rate-limit";

const MAX_CONNECTIONS = 5;
const VALIDATE_TIMEOUT_MS = 15_000;

const addSchema = z.object({
    provider: z.enum(PROVIDERS),
    label: z.string().trim().min(1, { message: "Label is required." }).max(40),
    apiKey: z.string().trim().min(10, { message: "That doesn't look like an API key." }).max(300),
}).strict();

const idSchema = z.object({ connectionId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/) }).strict();

function validationMessage(error: unknown, apiKey: string): string {
    if (error instanceof ProviderError) {
        if (error.kind === "auth") return "The provider rejected this API key.";
        if (error.kind === "rate_limit") return "The provider rate-limited the check. Try again in a minute.";
        if (error.kind === "ambiguous") return "Couldn't reach the provider to check the key. Try again.";
    }
    return `Couldn't verify the key: ${errorMessage(error, [apiKey])}`;
}

/**
 * Store a user's own AI provider key (BYOK). The key is validated, written to Secret Manager,
 * and never returned or logged. Firestore keeps only metadata + a reference.
 */
export const addAIConnection = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { provider, label, apiKey } = parse(addSchema, request.data);
    if (!isByokProviderEnabled(provider)) throw new HttpsError("failed-precondition", "OpenAI keys are coming soon. Add a Google Gemini key for now.");
    const workspaceId = await ensureWorkspace(uid);

    const active = await connectionsRef(workspaceId).where("status", "in", ["active", "invalid"]).get();
    if (active.size >= MAX_CONNECTIONS) {
        throw new HttpsError("resource-exhausted", `You can have up to ${MAX_CONNECTIONS} AI connections. Revoke one first.`);
    }

    try {
        await getProvider(provider).validateKey(apiKey, VALIDATE_TIMEOUT_MS);
    } catch (error) {
        throw new HttpsError("invalid-argument", validationMessage(error, apiKey));
    }

    // The first Gemini key becomes the default. A new key also takes over when the current default is no longer working.
    const currentDefault = active.docs.map((d) => d.data() as AIConnectionDoc).find((c) => c.isDefault);
    const becomesDefault = provider === "gemini" && (!currentDefault || currentDefault.status !== "active");

    const ref = connectionsRef(workspaceId).doc();
    const secretRef = await getSecretStore().create(`byok-${workspaceId}-${ref.id}`, apiKey);
    const now = FieldValue.serverTimestamp();
    const batch = getFirestore().batch();
    if (becomesDefault && currentDefault) {
        for (const doc of active.docs) if ((doc.data() as AIConnectionDoc).isDefault) batch.update(doc.ref, { isDefault: false, updatedAt: now });
    }
    batch.set(ref, {
        id: ref.id,
        provider,
        label,
        keyHint: keyHint(apiKey),
        billingMode: "byok",
        status: "active",
        isDefault: becomesDefault,
        lastValidatedAt: now,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
    });
    batch.set(connectionSecretsRef(workspaceId).doc(ref.id), { secretRef, createdAt: now });
    await batch.commit();

    await writeAudit(workspaceId, uid, "ai.connection.add", ref.id, { provider, isDefault: becomesDefault });
    return { id: ref.id, provider, label, keyHint: keyHint(apiKey), status: "active", isDefault: becomesDefault };
});

/** Re-check a stored key and update its status. */
export const testAIConnection = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { connectionId } = parse(idSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const ref = connectionsRef(workspaceId).doc(connectionId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()!.status === "revoked") throw new HttpsError("not-found", "AI connection not found.");

    const secretRef = (await connectionSecretsRef(workspaceId).doc(connectionId).get()).data()?.secretRef as string | undefined;
    if (!secretRef) throw new HttpsError("failed-precondition", "No key stored for this connection. Add it again.");
    const apiKey = await getSecretStore().access(secretRef);

    let ok = true;
    let message = "";
    try {
        await getProvider(snap.data()!.provider).validateKey(apiKey, VALIDATE_TIMEOUT_MS);
    } catch (error) {
        // Only a rejected key marks the connection invalid; transient failures leave it as is.
        ok = !(error instanceof ProviderError && error.kind === "auth");
        message = validationMessage(error, apiKey);
        if (ok) throw new HttpsError("unavailable", message);
    }

    await ref.update({
        status: ok ? "active" : "invalid",
        lastValidatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        lastError: ok ? FieldValue.delete() : message,
    });
    await writeAudit(workspaceId, uid, "ai.connection.test", connectionId, { ok });
    return { id: connectionId, status: ok ? "active" : "invalid", message: ok ? "Key works." : message };
});

/** Delete the stored key and detach the connection from any persona using it. */
export const revokeAIConnection = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { connectionId } = parse(idSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const ref = connectionsRef(workspaceId).doc(connectionId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("not-found", "AI connection not found.");

    const secretDoc = connectionSecretsRef(workspaceId).doc(connectionId);
    const secretRef = (await secretDoc.get()).data()?.secretRef as string | undefined;
    if (secretRef) await getSecretStore().destroy(secretRef);

    const usingPersonas = await personasRef(workspaceId).where("ai.connectionId", "==", connectionId).get();
    const batch = getFirestore().batch();
    const wasDefault = (snap.data() as AIConnectionDoc).isDefault === true;
    batch.update(ref, { status: "revoked", isDefault: false, updatedAt: FieldValue.serverTimestamp(), lastError: FieldValue.delete() });
    batch.delete(secretDoc);
    // Removing the default hands the role to the oldest other working Gemini key (or leaves none).
    let promoted: string | undefined;
    if (wasDefault) {
        const others = await connectionsRef(workspaceId).where("status", "==", "active").get();
        const next = others.docs
            .filter((d) => d.id !== connectionId && d.data().provider === "gemini")
            .sort((a, b) => (a.data().createdAt?.toMillis?.() ?? 0) - (b.data().createdAt?.toMillis?.() ?? 0))[0];
        if (next) {
            promoted = next.id;
            batch.update(next.ref, { isDefault: true, updatedAt: FieldValue.serverTimestamp() });
        }
    }
    for (const persona of usingPersonas.docs) {
        // Fall back to managed credits; bump version so stale editors can't overwrite this.
        batch.update(persona.ref, {
            "ai.connectionId": FieldValue.delete(),
            "version": FieldValue.increment(1),
            "updatedAt": FieldValue.serverTimestamp(),
        });
    }
    await batch.commit();

    await writeAudit(workspaceId, uid, "ai.connection.revoke", connectionId, { detachedPersonas: usingPersonas.size, ...(promoted ? { promotedDefault: promoted } : {}) });
    return { id: connectionId, status: "revoked", detachedPersonas: usingPersonas.size, ...(promoted ? { newDefaultId: promoted } : {}) };
});

/** Choose which saved key pays for AI once free credits are used up (and for Create Post and Ask). */
export const setDefaultAIConnection = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { connectionId } = parse(idSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const target = connectionsRef(workspaceId).doc(connectionId);
    await getFirestore().runTransaction(async (tx) => {
        const all = await tx.get(connectionsRef(workspaceId).where("status", "in", ["active", "invalid"]));
        const chosen = all.docs.find((d) => d.id === connectionId);
        if (!chosen) throw new HttpsError("not-found", "AI connection not found.");
        const data = chosen.data() as AIConnectionDoc;
        if (data.status !== "active") throw new HttpsError("failed-precondition", "That key isn't working. Test or replace it before making it the default.");
        if (data.provider !== "gemini") throw new HttpsError("failed-precondition", "Only Google Gemini keys can be the default for now. OpenAI is coming soon.");
        for (const doc of all.docs) {
            if (doc.id !== connectionId && (doc.data() as AIConnectionDoc).isDefault) tx.update(doc.ref, { isDefault: false, updatedAt: FieldValue.serverTimestamp() });
        }
        tx.update(target, { isDefault: true, updatedAt: FieldValue.serverTimestamp() });
    });
    await writeAudit(workspaceId, uid, "ai.connection.default", connectionId);
    return { id: connectionId, isDefault: true };
});
