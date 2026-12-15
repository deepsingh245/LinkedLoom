import type { PersonaFormValues } from "@/lib/schemas/persona";
import type { PersonaInput } from "@/types/autopilot";

/** Form values for "how this persona pays": the workspace default (credits first, then the default key), credits only, or a key id. */
export const DEFAULT_BILLING_ID = "default";
export const CREDITS_ONLY_ID = "credits";

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export const emptyPersonaValues = (): PersonaFormValues => ({
  name: "",
  description: "",
  identity: { role: "", targetAudience: "", tone: "professional", language: "English", customInstructions: "" },
  research: {
    topics: [],
    keywords: [],
    excludedTopics: [],
    feedUrls: [],
    freshnessHours: 48,
    minSourceCount: 2,
    webSearch: false,
    autoRun: false,
  },
  publishing: {
    accountIds: ["linkedin"],
    postsPerDay: 1,
    timezone: browserTimeZone(),
    postingWindows: [{ start: "09:00", end: "11:00" }],
    approvalMode: "manual",
    allowImages: false,
  },
  ai: { connectionId: DEFAULT_BILLING_ID, modelProfile: "balanced", monthlyCreditLimit: 1000 },
});

/**
 * Leave out empty optional strings so the backend clears them instead of storing "".
 * Omit the key entirely: the callable SDK sends `undefined` values as `null`, which the schema rejects.
 */
export function toPersonaInput(v: PersonaFormValues): PersonaInput {
  const { description, ...rest } = v;
  const { customInstructions, ...identity } = v.identity;
  return {
    ...rest,
    ...(description?.trim() ? { description: description.trim() } : {}),
    identity: { ...identity, ...(customInstructions?.trim() ? { customInstructions: customInstructions.trim() } : {}) },
    ai: {
      modelProfile: v.ai.modelProfile,
      monthlyCreditLimit: v.ai.monthlyCreditLimit,
      ...(v.ai.connectionId === CREDITS_ONLY_ID ? { billing: "credits" as const } : v.ai.connectionId !== DEFAULT_BILLING_ID ? { connectionId: v.ai.connectionId } : {}),
    },
  };
}
