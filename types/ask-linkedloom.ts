import type { ModelProfile, PersonaTone, PostingWindow } from "./autopilot";

export type AskTurnKind = "help" | "question" | "created" | "cancelled" | "answer" | "confirm" | "done";

/** Which part of the app an action changed (the browser refreshes exactly that data). */
export type AskMutatedDomain = "posts" | "autopilot" | "analytics" | "integrations";

/** A step that waits for a click. Only what the person needs to decide; the arguments stay on the server. */
export interface AskPendingAction {
  id: string;
  title: string;
  consequence: string;
  expiresAt: string;
}

export type AskActionState = "waiting" | "working" | "confirmed" | "cancelled" | "replaced" | "failed";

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
  pendingAction?: AskPendingAction;
  actionState?: AskActionState;
}

export interface AskTurnRequest {
  workspaceId?: string;
  message: string;
  pendingDraft?: AskPendingDraft;
  timezone?: string;
  idempotencyKey?: string;
  /** From an earlier reply; continues that conversation. */
  sessionId?: string;
  /** Whether Autopilot is switched on in this app (the assistant only offers Autopilot actions then). */
  autopilotAvailable?: boolean;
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
  sessionId?: string;
  pendingAction?: AskPendingAction;
  mutatedDomains?: AskMutatedDomain[];
}

export interface AskConfirmRequest {
  workspaceId?: string;
  sessionId: string;
  pendingActionId: string;
  decision: "confirm" | "cancel";
}

export interface AskConfirmResponse {
  kind: "done" | "cancelled" | "answer";
  reply: string;
  sessionId: string;
  mutatedDomains: AskMutatedDomain[];
  links?: AskActionLink[];
}
