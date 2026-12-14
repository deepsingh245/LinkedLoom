import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { PERSONA_LIMITS } from "./limits";
import {
    deletePersonaSchema,
    personaInputSchema,
    setAutopilotEnabledSchema,
    setPersonaApprovalModeSchema,
    setPersonaStatusSchema,
    updatePersonaSchema,
    type PersonaInput,
} from "./schema";
import type { PersonaStatus } from "./types";
import { ensureWorkspace, personasRef, settingsRef, workspaceRef, writeAudit } from "./workspace";
import { parse, requireUid } from "../shared/callable";
import { assertConnectionUsable } from "../ai-core/connections-store";
import { syncScheduleFor } from "./scheduling/schedule-index";
import { linkedinStatus } from "./approval/approve";
import { enforceRateLimit } from "../shared/rate-limit";

const RECEIPT_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

export async function assertWorkspaceAccess(uid: string, workspaceId: string): Promise<string> {
    if (workspaceId === uid) {
        return ensureWorkspace(uid);
    }
    const member = await workspaceRef(workspaceId).collection("members").doc(uid).get();
    if (!member.exists) {
        throw new HttpsError("permission-denied", "You do not have access to this workspace.");
    }
    return workspaceId;
}

export interface CreatePersonaInWorkspaceParams {
    uid: string;
    workspaceId: string;
    input: PersonaInput;
    status?: Extract<PersonaStatus, "active" | "paused">;
    idempotencyKey?: string;
    source?: "editor" | "ask_linkedloom";
}

export interface CreatePersonaInWorkspaceResult {
    id: string;
    version: number;
    status: Extract<PersonaStatus, "active" | "paused">;
    deduplicated: boolean;
}

/**
 * Shared persona persistence path used by both the standard editor (`createPersona`)
 * and Ask LinkedLoom (`status: "paused"`, inactive draft with optional idempotency).
 */
export async function createPersonaInWorkspace({
    uid,
    workspaceId,
    input,
    status = "active",
    idempotencyKey,
    source = "editor",
}: CreatePersonaInWorkspaceParams): Promise<CreatePersonaInWorkspaceResult> {
    await assertWorkspaceAccess(uid, workspaceId);
    if (idempotencyKey && !RECEIPT_ID_RE.test(idempotencyKey)) {
        throw new HttpsError("invalid-argument", "Invalid idempotencyKey.");
    }
    if (input.ai.connectionId) {
        await assertConnectionUsable(workspaceId, input.ai.connectionId);
    }

    const collection = personasRef(workspaceId);
    const receipts = workspaceRef(workspaceId).collection("personaCreateReceipts");
    const receiptRef = idempotencyKey ? receipts.doc(idempotencyKey) : null;
    const ref = collection.doc();

    const outcome = await getFirestore().runTransaction(async (tx) => {
        if (receiptRef) {
            const receiptSnap = await tx.get(receiptRef);
            if (receiptSnap.exists) {
                const receipt = receiptSnap.data() as { personaId?: string; version?: number; status?: Extract<PersonaStatus, "active" | "paused"> };
                if (receipt.personaId) {
                    const existingSnap = await tx.get(collection.doc(receipt.personaId));
                    if (existingSnap.exists) {
                        const existing = existingSnap.data()!;
                        return {
                            id: receipt.personaId,
                            version: (existing.version as number) ?? receipt.version ?? 1,
                            status: ((existing.status as Extract<PersonaStatus, "active" | "paused">) ?? receipt.status ?? status),
                            deduplicated: true,
                        };
                    }
                }
            }
        }

        const active = await tx.get(collection.where("status", "in", ["active", "paused"]));
        if (active.size >= PERSONA_LIMITS.personasPerWorkspace) {
            throw new HttpsError(
                "resource-exhausted",
                `You can have up to ${PERSONA_LIMITS.personasPerWorkspace} personas. Archive one first.`
            );
        }

        const now = FieldValue.serverTimestamp();
        const isPaused = status === "paused";
        tx.set(ref, {
            ...input,
            research: {
                ...input.research,
                // Inactive chat drafts never start automatic research.
                autoRun: isPaused ? false : input.research.autoRun,
                sourceIds: [],
            },
            // New personas always start with manual approval; auto-publish is a separate, confirmed opt-in.
            publishing: { ...input.publishing, approvalMode: "manual" },
            id: ref.id,
            workspaceId,
            status,
            version: 1,
            createdBy: uid,
            createdAt: now,
            updatedAt: now,
        });

        if (receiptRef) {
            tx.set(receiptRef, {
                personaId: ref.id,
                version: 1,
                status,
                createdBy: uid,
                createdAt: now,
            });
        }

        return { id: ref.id, version: 1, status, deduplicated: false };
    });

    if (!outcome.deduplicated) {
        await writeAudit(workspaceId, uid, "persona.create", outcome.id, {
            name: input.name,
            status: outcome.status,
            source,
        });
        await syncScheduleFor(workspaceId, outcome.id);
    }

    return outcome;
}

/**
 * Create a persona in the caller's personal workspace (workspaces/{uid}).
 * The workspace is always derived from the auth token, never from client input.
 */
export const createPersona = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const input = parse(personaInputSchema, request.data);
    const result = await createPersonaInWorkspace({
        uid,
        workspaceId: uid,
        input,
        status: "active",
        source: "editor",
    });
    return { id: result.id, version: result.version };
});

/**
 * Replace a persona's configuration. Rejects stale edits via expectedVersion.
 */
export const updatePersona = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { personaId, expectedVersion, persona } = parse(updatePersonaSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    if (persona.ai.connectionId) await assertConnectionUsable(workspaceId, persona.ai.connectionId);
    const ref = personasRef(workspaceId).doc(personaId);

    const version = await getFirestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Persona not found.");
        const current = snap.data()!;
        if (current.status === "archived") {
            throw new HttpsError("failed-precondition", "Archived personas can't be edited. Restore it first.");
        }
        if (current.version !== expectedVersion) {
            throw new HttpsError("aborted", "This persona was changed elsewhere. Reload and try again.");
        }
        const next = current.version + 1;
        tx.update(ref, {
            ...persona,
            research: { ...persona.research, sourceIds: current.research?.sourceIds ?? [] },
            // Editing never changes the approval mode (see setPersonaApprovalMode).
            publishing: { ...persona.publishing, approvalMode: current.publishing?.approvalMode === "automatic" ? "automatic" : "manual" },
            // Optional fields removed by the user must be cleared, not kept.
            description: persona.description ?? FieldValue.delete(),
            version: next,
            updatedAt: FieldValue.serverTimestamp(),
        });
        return next;
    });

    await writeAudit(workspaceId, uid, "persona.update", personaId, { version });
    await syncScheduleFor(workspaceId, personaId);
    return { id: personaId, version };
});

/**
 * Pause, resume (active) or archive a persona.
 */
export const setPersonaStatus = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { personaId, status } = parse(setPersonaStatusSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const collection = personasRef(workspaceId);
    const ref = collection.doc(personaId);

    await getFirestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Persona not found.");
        const current = snap.data()!;
        if (current.status === status) return;

        // Restoring an archived persona counts against the limit again.
        if (current.status === "archived") {
            const active = await tx.get(collection.where("status", "in", ["active", "paused"]));
            if (active.size >= PERSONA_LIMITS.personasPerWorkspace) {
                throw new HttpsError(
                    "resource-exhausted",
                    `You can have up to ${PERSONA_LIMITS.personasPerWorkspace} personas. Archive one first.`
                );
            }
        }
        tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    });

    await writeAudit(workspaceId, uid, "persona.status", personaId, { status });
    await syncScheduleFor(workspaceId, personaId);
    return { id: personaId, status };
});

/**
 * Permanently delete a persona. Only archived personas can be deleted.
 */
export const deletePersona = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { personaId } = parse(deletePersonaSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const ref = personasRef(workspaceId).doc(personaId);

    await getFirestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Persona not found.");
        if (snap.data()!.status !== "archived") {
            throw new HttpsError("failed-precondition", "Archive the persona before deleting it.");
        }
        tx.delete(ref);
    });

    await writeAudit(workspaceId, uid, "persona.delete", personaId);
    await syncScheduleFor(workspaceId, personaId); // persona is gone → removes its schedule entry
    return { id: personaId, deleted: true };
});

/**
 * Turn opt-in auto-publish on or off for one persona. "automatic" means drafts that pass verification
 * with a high enough quality score are scheduled into the next free slot without review.
 * Needs explicit confirmation, Autopilot on, and a working LinkedIn connection. The kill switch still
 * stops everything; turning it back to "manual" never touches posts that are already scheduled.
 */
export const setPersonaApprovalMode = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { personaId, mode } = parse(setPersonaApprovalModeSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);
    const ref = personasRef(workspaceId).doc(personaId);

    if (mode === "automatic") {
        const [settings, linkedin] = await Promise.all([settingsRef(workspaceId).get(), linkedinStatus(uid)]);
        if (settings.data()?.autopilotEnabled === false) throw new HttpsError("failed-precondition", "Autopilot is stopped. Turn it on first.");
        if (!linkedin.connected || linkedin.expired) throw new HttpsError("failed-precondition", "Connect LinkedIn in Settings before turning on auto-publish.");
    }

    const version = await getFirestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpsError("not-found", "Persona not found.");
        const current = snap.data()!;
        if (current.status === "archived") throw new HttpsError("failed-precondition", "Restore the persona first.");
        if ((current.publishing?.approvalMode ?? "manual") === mode) return current.version as number;
        const next = (current.version as number) + 1;
        tx.update(ref, { "publishing.approvalMode": mode, version: next, updatedAt: FieldValue.serverTimestamp() });
        return next;
    });

    await writeAudit(workspaceId, uid, "persona.approvalMode", personaId, { mode });
    return { id: personaId, approvalMode: mode, version };
});

/**
 * Global kill switch for all Autopilot activity in the workspace.
 */
export const setAutopilotEnabled = onCall(async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "write");
    const { enabled } = parse(setAutopilotEnabledSchema, request.data);
    const workspaceId = await ensureWorkspace(uid);

    await settingsRef(workspaceId).set(
        { autopilotEnabled: enabled, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
    );

    await writeAudit(workspaceId, uid, "autopilot.toggle", undefined, { enabled });
    return { autopilotEnabled: enabled };
});
