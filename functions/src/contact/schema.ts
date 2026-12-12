import { z } from "zod";

/** Topics a visitor can pick. Mirrored in lib/schemas/contact.ts (web app). */
export const CONTACT_TOPICS = ["general", "support", "billing", "account-deletion", "feedback"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

const TOPIC_LABELS: Record<ContactTopic, string> = {
    general: "General question",
    support: "Help with LinkedLoom",
    billing: "Billing",
    "account-deletion": "Account deletion",
    feedback: "Feedback",
};

export const topicLabel = (topic: ContactTopic) => TOPIC_LABELS[topic];

export const CONTACT_LIMITS = {
    nameMax: 100,
    emailMax: 254,
    messageMin: 10,
    messageMax: 5000,
    pageMax: 200,
} as const;

export const contactSchema = z.object({
    name: z.string().trim().min(1, { message: "Enter your name." }).max(CONTACT_LIMITS.nameMax),
    email: z.string().trim().toLowerCase().max(CONTACT_LIMITS.emailMax).email({ message: "Enter a valid email address." }),
    topic: z.enum(CONTACT_TOPICS),
    message: z.string().trim()
        .min(CONTACT_LIMITS.messageMin, { message: `Write at least ${CONTACT_LIMITS.messageMin} characters.` })
        .max(CONTACT_LIMITS.messageMax, { message: `Keep it under ${CONTACT_LIMITS.messageMax} characters.` }),
    /** Honeypot: hidden from people, filled in by bots. Any value means "drop silently". */
    website: z.string().max(500).optional(),
    /** Where the form was sent from, e.g. "/contact" or "/settings/contact". */
    page: z.string().trim().max(CONTACT_LIMITS.pageMax).regex(/^\/[\w\-/]*$/).optional(),
}).strict();

export type ContactInput = z.infer<typeof contactSchema>;

export const isSpamTrap = (input: Pick<ContactInput, "website">) => !!input.website?.trim();

const escapeHtml = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Strip CR/LF so a name can't inject extra mail headers through the subject. */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

export interface MailDoc {
    to: string;
    replyTo: string;
    message: { subject: string; text: string; html: string };
}

/**
 * Document queued in `mail` and sent by sendQueuedMail (mailer.ts).
 * Reply-To is the sender, so answering the email replies to them directly.
 */
export function buildMail(input: ContactInput, inbox: string, meta: { id: string; accountEmail?: string | null; signedIn: boolean }): MailDoc {
    const topic = topicLabel(input.topic);
    const subject = oneLine(`[LinkedLoom] ${topic}: ${input.name}`).slice(0, 200);
    const account = meta.signedIn ? `Signed in${meta.accountEmail ? ` as ${meta.accountEmail}` : ""}` : "Not signed in";
    const details = [
        `From: ${oneLine(input.name)} <${input.email}>`,
        `Topic: ${topic}`,
        `Account: ${account}`,
        input.page ? `Sent from: ${input.page}` : null,
        `Message ID: ${meta.id}`,
    ].filter(Boolean) as string[];

    const text = `${details.join("\n")}\n\n${input.message}\n`;
    const html = [
        `<p>${details.map(escapeHtml).join("<br>")}</p>`,
        `<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>`,
        `<p style="color:#67717c;font-size:12px">Reply to this email to answer ${escapeHtml(oneLine(input.name))}.</p>`,
    ].join("\n");

    return { to: inbox, replyTo: input.email, message: { subject, text, html } };
}
