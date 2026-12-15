export type FaqTopicId =
    | "autopilot_overview"
    | "approval_safety"
    | "editor_studio"
    | "calendar_publishing"
    | "linkedin_connection"
    | "ai_keys_credits"
    | "help_contact";

export interface FaqEntry {
    id: FaqTopicId;
    keywords: string[];
    answer: string;
    links: Array<{ label: string; href: string }>;
}

export const FAQ_ENTRIES: FaqEntry[] = [
    {
        id: "approval_safety",
        keywords: ["approve", "approval", "auto-publish", "autopublish", "pause", "stop all", "kill switch", "control", "publish without asking"],
        answer:
            "Every Autopilot persona starts in manual approval mode: drafts wait in your Approval inbox until you review and click Approve & schedule. Auto-publish is off by default and requires explicit confirmation per persona. You can also pause any persona or use Stop all on the Autopilot page to halt research and approvals immediately.",
        links: [
            { label: "Open Autopilot", href: "/autopilot" },
            { label: "Review drafts inbox", href: "/autopilot#approval" },
        ],
    },
    {
        id: "ai_keys_credits",
        keywords: ["byok", "api key", "keys", "credit", "credits", "gemini", "openai", "quota", "model"],
        answer:
            "Every workspace gets 200 free AI credits each month (refilled on the 1st). Credits are used first, for Autopilot, Create Post and Ask. When they run out, LinkedLoom uses your default Google Gemini key if you added one under Settings > AI keys (the first key you add becomes the default, and you can change it). Without a key, AI tasks pause until the credits refill. A persona can also use a specific key or credits only. OpenAI keys are coming soon. Keys are stored in Secret Manager and only shown masked.",
        links: [
            { label: "Manage AI keys", href: "/settings/ai-keys" },
            { label: "View credits & usage", href: "/settings/credits" },
        ],
    },
    {
        id: "linkedin_connection",
        keywords: ["linkedin", "connect", "oauth", "token", "expired", "platform", "reddit", "twitter", "x "],
        answer:
            "LinkedLoom currently publishes to LinkedIn only (other platforms are not supported). You connect your LinkedIn account in Settings → Connections before scheduling or publishing posts.",
        links: [{ label: "Go to Connections", href: "/settings/connections" }],
    },
    {
        id: "calendar_publishing",
        keywords: ["calendar", "schedule", "queue", "slot", "posting window", "timezone", "missed", "retry", "republish"],
        answer:
            "When you approve a draft, LinkedLoom places it into your persona's next free posting window on your Calendar. The background publisher checks due posts every 10 minutes and publishes each post once; posts more than 3 hours late are held as Missed for you to decide.",
        links: [
            { label: "Open Calendar", href: "/calendar" },
            { label: "View Posts queue", href: "/schedule" },
        ],
    },
    {
        id: "editor_studio",
        keywords: ["content studio", "editor", "write", "rephrase", "manual", "image", "preview"],
        answer:
            "In Content Studio you can write LinkedIn posts yourself, generate or rephrase copy with AI, add or generate an image, preview the LinkedIn 'see more' fold, and save drafts or schedule them directly.",
        links: [
            { label: "Open Content Studio", href: "/create" },
            { label: "Open Posts", href: "/schedule" },
        ],
    },
    {
        id: "help_contact",
        keywords: ["contact", "support", "help", "guide", "tour", "starter", "bug", "delete account"],
        answer:
            "You can replay the Starter guide or send a message to the LinkedLoom team from Help & contact.",
        links: [{ label: "Open Help & contact", href: "/settings/contact" }],
    },
    {
        id: "autopilot_overview",
        keywords: ["autopilot", "how does", "how it works", "persona", "research", "rss", "sources", "draft", "fact-check", "verify"],
        answer:
            "Autopilot lets you set up personas with a role, audience, tone, topics, and posting windows. When you run research, Autopilot reads your chosen RSS feeds or web sources, extracts cited claims, drafts LinkedIn posts in that persona's voice, fact-checks claims against source quotes, and places drafts in your Approval inbox. Nothing goes out without your approval by default.",
        links: [
            { label: "Open Autopilot", href: "/autopilot" },
            { label: "Create a persona", href: "/autopilot/new" },
        ],
    },
];

export function answerCuratedFaq(message: string, topicHint?: FaqTopicId): { answer: string; links: Array<{ label: string; href: string }> } {
    if (topicHint) {
        const byHint = FAQ_ENTRIES.find((entry) => entry.id === topicHint);
        if (byHint) return { answer: byHint.answer, links: byHint.links };
    }

    const lower = message.toLowerCase();
    let best: { entry: FaqEntry; score: number } | null = null;
    for (const entry of FAQ_ENTRIES) {
        const score = entry.keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
        if (score > 0 && (!best || score > best.score)) {
            best = { entry, score };
        }
    }

    const selected = best?.entry ?? FAQ_ENTRIES[FAQ_ENTRIES.length - 1];
    return { answer: selected.answer, links: selected.links };
}
