import { onCall, HttpsError } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { parse } from "../shared/callable";
import { buildMail, contactSchema, isSpamTrap } from "./schema";
import { checkContactRate, clientIp, senderKey } from "./rate-limit";

/** Where new messages are emailed (by sendQueuedMail, mailer.ts). Unset: messages are only stored. */
const inbox = () => process.env.CONTACT_INBOX_EMAIL?.trim() || "";
const salt = () => process.env.CONTACT_HASH_SALT || process.env.GCLOUD_PROJECT || "linkedloom";

/**
 * "Contact us" form. Open to signed-out visitors and signed-in users.
 * Stores the message in `contactMessages` (server-only) and, when CONTACT_INBOX_EMAIL is set, queues an email in
 * `mail`, which sendQueuedMail (mailer.ts) sends over SMTP. All writes happen in one transaction with the
 * rate-limit check, so a message is never emailed without being stored (or the other way round).
 */
export const submitContactMessage = onCall({ maxInstances: 5 }, async (request) => {
    const input = parse(contactSchema, request.data);

    // Bots fill the hidden field; pretend it worked and keep nothing.
    if (isSpamTrap(input)) return { ok: true };

    const db = getFirestore();
    const uid = request.auth?.uid ?? null;
    const accountEmail = (request.auth?.token?.email as string | undefined) ?? null;
    const raw = request.rawRequest;
    const key = senderKey({ uid, ip: clientIp(raw?.headers ?? {}, raw?.ip) }, salt());
    const rateRef = db.collection("contactRateLimits").doc(key);
    const messageRef = db.collection("contactMessages").doc();
    const to = inbox();
    const userAgent = String(raw?.headers?.["user-agent"] ?? "").slice(0, 300);

    await db.runTransaction(async (tx) => {
        const snap = await tx.get(rateRef);
        const previous = ((snap.data()?.sentAt as number[] | undefined) ?? []);
        const { allowed, keep } = checkContactRate(previous, Date.now());
        if (!allowed) {
            throw new HttpsError("resource-exhausted", "You've sent several messages recently. Please try again in an hour.");
        }
        tx.set(rateRef, { sentAt: keep, updatedAt: FieldValue.serverTimestamp() });
        tx.create(messageRef, {
            name: input.name,
            email: input.email,
            topic: input.topic,
            message: input.message,
            page: input.page ?? null,
            uid,
            accountEmail,
            userAgent,
            status: "new",
            emailed: !!to,
            createdAt: FieldValue.serverTimestamp(),
        });
        if (to) {
            tx.create(db.collection("mail").doc(messageRef.id), {
                ...buildMail(input, to, { id: messageRef.id, accountEmail, signedIn: !!uid }),
                contactMessageId: messageRef.id,
            });
        }
    });

    if (!to) logger.warn("Contact message stored but not emailed: CONTACT_INBOX_EMAIL is not set.", { id: messageRef.id });
    return { ok: true, id: messageRef.id };
});
