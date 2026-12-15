import { FieldValue, getFirestore } from "firebase-admin/firestore";
import type { AuditAction } from "./types";

const db = () => getFirestore();

export const workspaceRef = (workspaceId: string) => db().collection("workspaces").doc(workspaceId);
export const personasRef = (workspaceId: string) => workspaceRef(workspaceId).collection("personas");
export const settingsRef = (workspaceId: string) => workspaceRef(workspaceId).collection("settings").doc("config");

/**
 * Creates the user's personal workspace (workspaceId == uid) on first use.
 * Idempotent: safe to call from every callable.
 */
export async function ensureWorkspace(uid: string): Promise<string> {
    const ref = workspaceRef(uid);
    const wallet = ref.collection("creditWallets").doc("main");
    await db().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const walletSnap = await tx.get(wallet);
        const now = FieldValue.serverTimestamp();
        if (!snap.exists) {
            tx.set(ref, { id: uid, ownerId: uid, type: "personal", createdAt: now });
            tx.set(ref.collection("members").doc(uid), { uid, role: "owner", createdAt: now });
            tx.set(settingsRef(uid), { autopilotEnabled: true, updatedAt: now });
        }
        // One-time trial credits (also back-fills workspaces created before credits existed).
        if (!walletSnap.exists) {
            tx.set(wallet, { balance: TRIAL_CREDITS, reserved: 0, updatedAt: now });
            tx.set(ref.collection("creditLedger").doc("trial-grant"), {
                type: "grant",
                amount: TRIAL_CREDITS,
                balanceAfter: TRIAL_CREDITS,
                currency: "LL_CREDITS",
                meta: { reason: "trial" },
                createdAt: now,
            });
        }
    });
    await topUpMonthlyCredits(uid);
    return uid;
}

/** Workspace ids already topped up this month on this instance, so the check costs one transaction per month, not one per call. */
const monthlyChecked = new Map<string, string>();

/**
 * The free monthly credits are granted the first time a workspace is used in a new month (the scheduled job in
 * billing/refill.ts does the same for everyone on the 1st; whichever runs first wins). Never fails the caller.
 */
async function topUpMonthlyCredits(workspaceId: string): Promise<void> {
    const month = new Date().toISOString().slice(0, 7);
    if (monthlyChecked.get(workspaceId) === month) return;
    try {
        // Loaded here because billing/credits imports this file.
        const { grantMonthlyCredits } = await import("../billing/credits");
        await grantMonthlyCredits(workspaceId);
        monthlyChecked.set(workspaceId, month);
    } catch (error) {
        console.error("Monthly credit top-up failed", error instanceof Error ? error.message : error);
    }
}

/** Credits every new workspace starts with (no payments until A6). */
export const TRIAL_CREDITS = Number(process.env.AUTOPILOT_TRIAL_CREDITS || 200);

export async function writeAudit(
    workspaceId: string,
    actorId: string,
    action: AuditAction,
    targetId?: string,
    meta?: Record<string, unknown>
) {
    await workspaceRef(workspaceId).collection("auditLogs").add({
        action,
        actorId,
        ...(targetId ? { targetId } : {}),
        ...(meta ? { meta } : {}),
        createdAt: FieldValue.serverTimestamp(),
    });
}
