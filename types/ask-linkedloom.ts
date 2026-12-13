import type { ModelProfile, PersonaTone, PostingWindow } from "./autopilot";

export type AskTurnKind = "help" | "question" | "created" | "cancelled";

export type AskRequiredField = "name" | "role" | "targetAudience" | "topics";

export interface AskActionLink {
  label: string;
  href: string;
}

export interface AskPendingDraft {
  name?: string;
  description?: string;
  role?: string;
  targetAudience?: string;
  tone?: PersonaTone;
  language?: string;
  customInstructions?: string;
  topics?: string[];
  keywords?: string[];
  excludedTopics?: string[];
  feedUrls?: string[];
  freshnessHours?: number;
  minSourceCount?: number;
  webSearch?: boolean;
  postsPerDay?: number;
  timezone?: string;
  postingWindows?: PostingWindow[];
  allowImages?: boolean;
  modelProfile?: ModelProfile;
  monthlyCreditLimit?: number;
  connectionId?: string;
  connectionHint?: string;
}

export interface AskConversationMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  kind?: AskTurnKind;
  links?: AskActionLink[];
  missingFields?: AskRequiredField[];
  adapter?: "live_ai" | "local_adapter";
}

export interface AskTurnRequest {
  workspaceId?: string;
  message: string;
  pendingDraft?: AskPendingDraft;
  timezone?: string;
  idempotencyKey?: string;
}

export interface AskTurnResponse {
  kind: AskTurnKind;
  reply: string;
  pendingDraft: AskPendingDraft | null;
  missingFields: AskRequiredField[];
  links?: AskActionLink[];
  draftId?: string;
  draftName?: string;
  draftStatus?: "paused";
  deduplicated?: boolean;
  adapter: "live_ai" | "local_adapter";
}
