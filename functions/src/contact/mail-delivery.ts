/**
 * Rules for sending the emails queued in `mail/{id}` (see mailer.ts). Kept free of Firebase and nodemailer so they
 * can be unit-tested. Document shape (written by the contact callable):
 *   { to, replyTo?, message: { subject, text, html? }, delivery? }
 */

/** Attempts before a transient failure becomes final. Each failed attempt is retried by Cloud Functions with backoff. */
export const MAX_ATTEMPTS = 5;
/** How long a claimed send may take before another invocation may take over (covers crashed instances). */
export const LEASE_MS = 2 * 60_000;

export type DeliveryState = "PROCESSING" | "RETRY" | "SUCCESS" | "ERROR";

export interface Delivery {
    state: DeliveryState;
    attempts: number;
    /** ms since epoch. */
    leaseExpireTime?: number;
    error?: string | null;
}

/**
 * What an invocation should do with a mail document:
 * - claim: send it now
 * - done: already sent, or failed for good; nothing to do (duplicate event or late retry)
 * - busy: another invocation is sending it right now; fail this one so it's retried later
 * - give-up: out of attempts; record the final error
 */
export type Decision = "claim" | "done" | "busy" | "give-up";

export function decide(delivery: Delivery | undefined | null, now: number): Decision {
    if (!delivery) return "claim";
    if (delivery.state === "SUCCESS" || delivery.state === "ERROR") return "done";
    if (delivery.state === "PROCESSING" && (delivery.leaseExpireTime ?? 0) > now) return "busy";
    if ((delivery.attempts ?? 0) >= MAX_ATTEMPTS) return "give-up";
    return "claim";
}

export class MailDocError extends Error {}

export interface MailOptions {
    from: string;
    to: string;
    replyTo?: string;
    subject: string;
    text: string;
    html?: string;
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

/** Validate a queued document and turn it into nodemailer options. Throws MailDocError for documents that can never be sent. */
export function toMailOptions(doc: Record<string, unknown>, from: string): MailOptions {
    const message = (doc.message ?? {}) as Record<string, unknown>;
    const to = typeof doc.to === "string" ? doc.to.trim() : "";
    const replyTo = typeof doc.replyTo === "string" ? doc.replyTo.trim() : "";
    const subject = typeof message.subject === "string" ? oneLine(message.subject) : "";
    const text = typeof message.text === "string" ? message.text : "";
    const html = typeof message.html === "string" ? message.html : undefined;

    if (!EMAIL.test(to)) throw new MailDocError("Missing or invalid recipient (to).");
    if (replyTo && !EMAIL.test(replyTo)) throw new MailDocError("Invalid reply-to address.");
    if (!subject) throw new MailDocError("Missing subject.");
    if (!text && !html) throw new MailDocError("Missing message body.");
    if (!from) throw new MailDocError("No sender address: set MAIL_FROM or use an SMTP URI that includes the user's email.");

    return { from, to, ...(replyTo ? { replyTo } : {}), subject: subject.slice(0, 250), text, ...(html ? { html } : {}) };
}

/**
 * Sender for outgoing mail: MAIL_FROM when set (e.g. `LinkedLoom <hello@yourdomain.com>`), otherwise the SMTP login
 * when it is an email address (Gmail and most providers only accept their own address as the sender).
 */
export function senderAddress(mailFrom: string | undefined, smtpUri: string | undefined): string {
    if (mailFrom?.trim()) return mailFrom.trim();
    try {
        const user = decodeURIComponent(new URL(smtpUri ?? "").username);
        return EMAIL.test(user) ? `LinkedLoom <${user}>` : "";
    } catch {
        return "";
    }
}

/**
 * Failures that retrying won't fix: bad login, rejected sender/recipient, or a permanent (5xx) SMTP reply.
 * Network problems, timeouts and 4xx replies ("try again later") are retried.
 */
export function isPermanentFailure(error: unknown): boolean {
    const err = (error ?? {}) as { code?: unknown; responseCode?: unknown };
    if (error instanceof MailDocError) return true;
    if (err.code === "EAUTH" || err.code === "EENVELOPE" || err.code === "EMESSAGE") return true;
    const status = typeof err.responseCode === "number" ? err.responseCode : NaN;
    return status >= 500 && status < 600;
}

/** Short, credential-free error text for the document and logs. */
export function describeError(error: unknown): string {
    const err = (error ?? {}) as { message?: unknown; code?: unknown; responseCode?: unknown };
    const message = typeof err.message === "string" ? err.message : String(error);
    // Never echo an SMTP URI (it contains the password) if a library includes it in a message.
    const safe = message.replace(/smtps?:\/\/[^\s]+/gi, "smtp://[redacted]");
    const code = typeof err.code === "string" ? `${err.code}: ` : "";
    return `${code}${safe}`.slice(0, 500);
}
