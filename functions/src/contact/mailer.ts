import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import * as logger from "firebase-functions/logger";
import { FieldValue, Timestamp, getFirestore, type DocumentReference } from "firebase-admin/firestore";
import type { Transporter } from "nodemailer";
import { LEASE_MS, MAX_ATTEMPTS, MailDocError, decide, describeError, isPermanentFailure, senderAddress, toMailOptions, type Delivery, type MailOptions } from "./mail-delivery";

/**
 * SMTP connection, e.g. smtps://you%40gmail.com:APP_PASSWORD@smtp.gmail.com:465 (stored in Secret Manager:
 * `firebase functions:secrets:set SMTP_URI`). Self-managed on purpose: Firebase Extensions shut down on 31 March 2027.
 */
const SMTP_URI = defineSecret("SMTP_URI");

/** Emulator only: MAIL_TRANSPORT=json "sends" to nodemailer's JSON transport, so tests never send real email. */
const useJsonTransport = () => process.env.FUNCTIONS_EMULATOR === "true" && process.env.MAIL_TRANSPORT === "json";

let cached: { key: string; transporter: Transporter } | null = null;

function transport(): { transporter: Transporter; from: string } | null {
    // Lazy: only this function needs nodemailer.
    const nodemailer = require("nodemailer") as typeof import("nodemailer");
    if (useJsonTransport()) {
        if (cached?.key !== "json") cached = { key: "json", transporter: nodemailer.createTransport({ jsonTransport: true }) };
        return { transporter: cached.transporter, from: senderAddress(process.env.MAIL_FROM, undefined) || "LinkedLoom <noreply@linkedloom.test>" };
    }
    const uri = SMTP_URI.value()?.trim();
    if (!uri) return null;
    if (cached?.key !== uri) cached = { key: uri, transporter: nodemailer.createTransport(uri) };
    return { transporter: cached.transporter, from: senderAddress(process.env.MAIL_FROM, uri) };
}

type ReadDelivery = Omit<Delivery, "leaseExpireTime"> & { leaseExpireTime?: Timestamp };

/**
 * Send one queued email, at most once per successful delivery:
 * 1. claim the document in a transaction (state PROCESSING + lease), so duplicate events and retries don't double-send;
 * 2. send through SMTP;
 * 3. record SUCCESS, or RETRY (throw, so Cloud Functions retries with backoff) / ERROR (final, no retry).
 */
export async function deliverMail(ref: DocumentReference, send: () => ReturnType<typeof transport>): Promise<void> {
    const db = getFirestore();
    const now = Date.now();

    const claim = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const data = snap.data()!;
        const raw = data.delivery as ReadDelivery | undefined;
        const delivery: Delivery | undefined = raw ? { ...raw, leaseExpireTime: raw.leaseExpireTime?.toMillis() } : undefined;
        const decision = decide(delivery, now);
        if (decision === "done") return null;
        if (decision === "busy") throw new Error("Another attempt is sending this email; retrying later.");
        if (decision === "give-up") {
            tx.update(ref, { "delivery.state": "ERROR", "delivery.endTime": FieldValue.serverTimestamp() });
            return null;
        }
        const attempts = (delivery?.attempts ?? 0) + 1;
        tx.update(ref, {
            delivery: {
                state: "PROCESSING",
                attempts,
                startTime: FieldValue.serverTimestamp(),
                leaseExpireTime: Timestamp.fromMillis(now + LEASE_MS),
                error: delivery?.error ?? null,
            },
        });
        return { data, attempts };
    });
    if (!claim) return;

    let options: MailOptions;
    let transporter: Transporter;
    try {
        const configured = send();
        if (!configured) throw new MailDocError("SMTP_URI isn't set. Run `firebase functions:secrets:set SMTP_URI` and redeploy.");
        transporter = configured.transporter;
        options = toMailOptions(claim.data, configured.from);
    } catch (error) {
        await ref.update({ "delivery.state": "ERROR", "delivery.error": describeError(error), "delivery.endTime": FieldValue.serverTimestamp() });
        logger.error("Queued email can't be sent.", { id: ref.id, error: describeError(error) });
        return;
    }

    try {
        const info = await transporter.sendMail(options);
        await ref.update({
            "delivery.state": "SUCCESS",
            "delivery.error": null,
            "delivery.endTime": FieldValue.serverTimestamp(),
            "delivery.info": {
                messageId: info.messageId ?? null,
                accepted: (info.accepted ?? []).map(String),
                rejected: (info.rejected ?? []).map(String),
                response: typeof info.response === "string" ? info.response.slice(0, 300) : null,
            },
        });
    } catch (error) {
        const final = isPermanentFailure(error) || claim.attempts >= MAX_ATTEMPTS;
        await ref.update({
            "delivery.state": final ? "ERROR" : "RETRY",
            "delivery.error": describeError(error),
            ...(final ? { "delivery.endTime": FieldValue.serverTimestamp() } : {}),
        });
        logger.warn(final ? "Email failed for good." : "Email failed; it will be retried.", { id: ref.id, attempt: claim.attempts, error: describeError(error) });
        // Throwing makes Cloud Functions retry the event (retry: true); final failures stop here.
        if (!final) throw error;
    }
}

/** Sends every document added to `mail` (the contact form queues one per message). */
export const sendQueuedMail = onDocumentCreated(
    { document: "mail/{id}", secrets: [SMTP_URI], retry: true, maxInstances: 3, timeoutSeconds: 60 },
    async (event) => {
        if (!event.data) return;
        await deliverMail(event.data.ref, transport);
    },
);
