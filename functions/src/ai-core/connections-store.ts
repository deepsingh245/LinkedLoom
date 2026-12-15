import { HttpsError } from "firebase-functions/v2/https";
import { workspaceRef } from "../autopilot/workspace";
import { isMockEnabled } from "./providers/mock";
import { getSecretStore } from "./secret-store";
import type { ProviderId } from "./types";

// Client-readable metadata (no key material).
export const connectionsRef = (workspaceId: string) => workspaceRef(workspaceId).collection("aiConnections");
// Server-only: where the Secret Manager reference lives. Denied to clients by rules.
export const connectionSecretsRef = (workspaceId: string) => workspaceRef(workspaceId).collection("aiConnectionSecrets");

export type ConnectionStatus = "active" | "invalid" | "revoked";

export interface AIConnectionDoc {
    id: string;
    provider: ProviderId;
    label: string;
    keyHint: string;
    billingMode: "byok";
    status: ConnectionStatus;
    /** The workspace's default key: pays for AI once free credits are used up (see billing-source.ts). At most one per workspace. */
    isDefault?: boolean;
    createdAt?: FirebaseFirestore.Timestamp;
    lastValidatedAt?: FirebaseFirestore.Timestamp;
    lastError?: string;
}

/** Throws unless the connection exists in this workspace and is active. */
export async function assertConnectionUsable(workspaceId: string, connectionId: string): Promise<AIConnectionDoc> {
    const snap = await connectionsRef(workspaceId).doc(connectionId).get();
    if (!snap.exists) throw new HttpsError("failed-precondition", "That AI connection doesn't exist.");
    const connection = snap.data() as AIConnectionDoc;
    if (connection.status !== "active") {
        throw new HttpsError("failed-precondition", `That AI connection is ${connection.status}. Test or replace it first.`);
    }
    return connection;
}

/** Resolve provider + plaintext key for a BYOK connection. The key must never leave the server. */
export async function resolveConnectionKey(workspaceId: string, connectionId: string): Promise<{ provider: ProviderId; apiKey: string }> {
    const connection = await assertConnectionUsable(workspaceId, connectionId);
    const secretSnap = await connectionSecretsRef(workspaceId).doc(connectionId).get();
    const secretRef = secretSnap.data()?.secretRef as string | undefined;
    if (!secretRef) throw new HttpsError("failed-precondition", "That AI connection has no stored key. Add it again.");
    const apiKey = await getSecretStore().access(secretRef);
    return { provider: connection.provider, apiKey };
}

/**
 * Providers a user may add keys for. OpenAI is coming soon: its code exists, but nothing else (Ask tools, web search)
 * works with it yet, so it stays off unless BYOK_OPENAI_ENABLED=true (or the mock AI runs under the emulators, which
 * keeps the OpenAI code paths testable).
 */
export function isByokProviderEnabled(provider: ProviderId): boolean {
    return provider === "gemini" || process.env.BYOK_OPENAI_ENABLED === "true" || isMockEnabled();
}

/** The workspace's default key, whatever its status (callers decide what to do with an invalid one), or null. */
export async function findDefaultConnection(workspaceId: string): Promise<AIConnectionDoc | null> {
    const snap = await connectionsRef(workspaceId).where("isDefault", "==", true).limit(5).get();
    const docs = snap.docs.map((d) => d.data() as AIConnectionDoc).filter((c) => c.status !== "revoked" && isByokProviderEnabled(c.provider));
    return docs[0] ?? null;
}

/** Mark a connection invalid after the provider rejected its key during a real call, so the screen and the resolver agree. */
export async function markConnectionInvalid(workspaceId: string, connectionId: string, message: string): Promise<void> {
    await connectionsRef(workspaceId).doc(connectionId).update({ status: "invalid", lastError: message.slice(0, 300), updatedAt: new Date() });
}
