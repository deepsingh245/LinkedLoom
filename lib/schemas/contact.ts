import { z } from "zod";

// Mirrors functions/src/contact/schema.ts (the server validates again).
export const CONTACT_TOPICS = [
    { value: "general", label: "General question" },
    { value: "support", label: "Help with LinkedLoom" },
    { value: "billing", label: "Billing" },
    { value: "account-deletion", label: "Account deletion" },
    { value: "feedback", label: "Feedback" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];

export const CONTACT_LIMITS = { nameMax: 100, emailMax: 254, messageMin: 10, messageMax: 5000 } as const;

const topicValues = CONTACT_TOPICS.map((topic) => topic.value) as [ContactTopic, ...ContactTopic[]];

export const isContactTopic = (value: string | null | undefined): value is ContactTopic =>
    !!value && (topicValues as string[]).includes(value);

export const contactSchema = z.object({
    name: z.string().trim().min(1, { message: "Enter your name." }).max(CONTACT_LIMITS.nameMax, { message: `Keep it under ${CONTACT_LIMITS.nameMax} characters.` }),
    email: z.string().trim().max(CONTACT_LIMITS.emailMax).email({ message: "Enter a valid email address so we can reply." }),
    topic: z.enum(topicValues, { message: "Choose a topic." }),
    message: z.string().trim()
        .min(CONTACT_LIMITS.messageMin, { message: `Write at least ${CONTACT_LIMITS.messageMin} characters.` })
        .max(CONTACT_LIMITS.messageMax, { message: `Keep it under ${CONTACT_LIMITS.messageMax} characters.` }),
    /** Honeypot. Hidden from people; bots fill it in. */
    website: z.string().optional(),
});

export type ContactFormValues = z.infer<typeof contactSchema>;
