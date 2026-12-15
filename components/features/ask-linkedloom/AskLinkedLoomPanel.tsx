"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "@/lib/use-router";
import { ArrowUpRight, Loader2, MessageSquare, RotateCcw, Send, SquarePen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/providers/auth-provider";
import { browserTimeZone } from "@/lib/autopilot/persona-draft";
import { clearAskSession, loadAskSession, saveAskSession } from "@/lib/ask-linkedloom/session";
import { callableErrorMessage, isOutOfCreditsError } from "@/lib/firebase/errors";
import { AUTOPILOT_AVAILABLE } from "@/lib/marketing";
import { useAskLinkedLoom, useConfirmAskAction } from "@/lib/query/hooks/use-ask-linkedloom";
import { autopilotPersonaRoute, Routes } from "@/lib/routes";
import { successToast } from "@/lib/toast";
import type { AskActionState, AskConversationMessage, AskPendingAction, AskPendingDraft } from "@/types/ask-linkedloom";

export const ASK_LINKEDLOOM_OPEN_EVENT = "linkedloom:open-ask";
/** The floating button in the app shell. Focus returns here when the panel closes. */
export const ASK_LINKEDLOOM_LAUNCHER_ID = "ask-linkedloom-launcher";

export function requestOpenAskLinkedLoom() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ASK_LINKEDLOOM_OPEN_EVENT));
  }
}

const STARTER_PROMPTS = [
  "What's in my drafts?",
  "What's scheduled this week?",
  ...(AUTOPILOT_AVAILABLE ? (["How does Autopilot work?", "Help me make an Autopilot"] as const) : []),
];

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `ask_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const WELCOME_MESSAGE: AskConversationMessage = {
  id: "welcome",
  role: "assistant",
  kind: "help",
  text: "Ask how LinkedLoom works, or ask me to look at your posts, save a draft or schedule one. Anything that publishes, or that is hard to undo, asks you to confirm first.",
};

const sessionStore = () => (typeof window === "undefined" ? undefined : window.sessionStorage);

const ACTION_STATE_LABEL: Partial<Record<AskActionState, string>> = {
  confirmed: "Confirmed",
  cancelled: "Cancelled. Nothing was changed.",
  replaced: "No longer waiting: you sent a new message.",
  failed: "This did not go through.",
};

interface AskLinkedLoomPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId?: string;
}

export function AskLinkedLoomPanel({ open, onOpenChange, workspaceId }: AskLinkedLoomPanelProps) {
  const { user } = useAuth();
  const router = useRouter();
  const activeWorkspace = workspaceId ?? user?.uid;

  const [messages, setMessages] = useState<AskConversationMessage[]>([WELCOME_MESSAGE]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState("");
  const [pendingDraft, setPendingDraft] = useState<AskPendingDraft | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());
  const [errorState, setErrorState] = useState<{ message: string; retryMessage: string; outOfCredits?: boolean } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const askMutation = useAskLinkedLoom(user?.uid);
  const confirmMutation = useConfirmAskAction(user?.uid);
  const busy = askMutation.isPending || confirmMutation.isPending;
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  /** Which confirmation card should take focus once it is on screen. */
  const focusActionRef = useRef<string | null>(null);

  // Switching user or workspace starts clean, then restores that user's conversation from this tab (if any).
  const [lastWorkspace, setLastWorkspace] = useState<string | undefined>(undefined);
  if (activeWorkspace !== lastWorkspace) {
    setLastWorkspace(activeWorkspace);
    const stored = loadAskSession(sessionStore(), user?.uid);
    setPendingDraft(null);
    setIdempotencyKey(makeIdempotencyKey());
    setErrorState(null);
    setSessionId(stored?.sessionId);
    setMessages(stored && stored.messages.length ? stored.messages : [WELCOME_MESSAGE]);
  }

  // Keep the conversation across reloads of this tab.
  useEffect(() => {
    if (!user?.uid || lastWorkspace !== activeWorkspace) return;
    const hasConversation = messages.some((m) => m.id !== "welcome");
    if (hasConversation) saveAskSession(sessionStore(), user.uid, { sessionId, messages });
  }, [messages, sessionId, user?.uid, activeWorkspace, lastWorkspace]);

  useEffect(() => {
    if (open) {
      // The launcher unmounts while the panel is open, so focus is on <body> by now; only a real element outside the panel counts as the opener.
      const active = document.activeElement;
      openerRef.current = active instanceof HTMLElement && active !== document.body && !active.closest("[role=dialog]") ? active : null;
    }
  }, [open]);

  // The message field is one row until the text needs more (up to its max height), so it stays level with the Send button.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input, open]);

  useEffect(() => {
    if (open) scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, messages, errorState]);

  // A confirmation card just appeared: move focus to its Confirm button so keyboard and screen reader users land on the decision.
  useEffect(() => {
    const id = focusActionRef.current;
    if (!id) return;
    const button = listRef.current?.querySelector<HTMLElement>(`[data-confirm-for="${id}"]`);
    if (button) {
      button.focus();
      focusActionRef.current = null;
    }
  }, [messages]);

  const newChat = () => {
    clearAskSession(sessionStore(), user?.uid);
    setSessionId(undefined);
    setMessages([WELCOME_MESSAGE]);
    setPendingDraft(null);
    setIdempotencyKey(makeIdempotencyKey());
    setErrorState(null);
    setInput("");
    setLiveAnnouncement("Started a new chat.");
    inputRef.current?.focus();
  };

  const sendMessage = async (rawText: string, options?: { isRetry?: boolean }) => {
    const text = rawText.trim();
    if (!text || busy) return;

    setErrorState(null);
    if (!options?.isRetry) {
      setInput("");
      setMessages((prev) => [
        // A card still waiting is replaced by whatever the person says next.
        ...prev.map((m) => (m.actionState === "waiting" ? { ...m, actionState: "replaced" as const } : m)),
        { id: `u_${Date.now()}`, role: "user", text },
      ]);
    }

    const requestKey = idempotencyKey;
    try {
      const res = await askMutation.mutateAsync({
        workspaceId: activeWorkspace,
        message: text,
        pendingDraft,
        timezone: browserTimeZone(),
        idempotencyKey: requestKey,
        ...(sessionId ? { sessionId } : {}),
        autopilotAvailable: AUTOPILOT_AVAILABLE,
      });

      setPendingDraft(res.pendingDraft);
      if (res.sessionId) setSessionId(res.sessionId);
      if (res.kind === "cancelled" || res.kind === "created") {
        setIdempotencyKey(makeIdempotencyKey());
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: res.reply,
          kind: res.kind,
          links: res.links,
          missingFields: res.missingFields,
          adapter: res.adapter,
          ...(res.pendingAction ? { pendingAction: res.pendingAction, actionState: "waiting" as const } : {}),
        },
      ]);
      setLiveAnnouncement(res.pendingAction ? `${res.reply} Confirmation needed: ${res.pendingAction.title}.` : res.reply);
      if (res.pendingAction) focusActionRef.current = res.pendingAction.id;
      // The composer is disabled while a reply is on its way, which drops focus; bring it back once it is enabled again.
      else requestAnimationFrame(() => inputRef.current?.focus());

      if (res.kind === "created" && res.draftId) {
        successToast(`Draft "${res.draftName ?? "Autopilot"}" saved (paused).`);
        onOpenChange(false);
        router.push(autopilotPersonaRoute(res.draftId));
      }
    } catch (error) {
      const msg = callableErrorMessage(
        error,
        "Could not reach Ask LinkedLoom. Your draft details are kept—please try again."
      );
      setErrorState({ message: msg, retryMessage: text, outOfCredits: isOutOfCreditsError(error) });
      setLiveAnnouncement(`Error: ${msg}`);
    }
  };

  const setActionState = (id: string, actionState: AskActionState) =>
    setMessages((prev) => prev.map((m) => (m.pendingAction?.id === id ? { ...m, actionState } : m)));

  const resolveAction = async (action: AskPendingAction, decision: "confirm" | "cancel") => {
    if (!sessionId || busy) return;
    setActionState(action.id, "working");
    try {
      const res = await confirmMutation.mutateAsync({ workspaceId: activeWorkspace, sessionId, pendingActionId: action.id, decision });
      setActionState(action.id, res.kind === "done" ? "confirmed" : res.kind === "cancelled" ? "cancelled" : "failed");
      setMessages((prev) => [
        ...prev,
        { id: `r_${Date.now()}`, role: "assistant", text: res.reply, kind: res.kind === "cancelled" ? "cancelled" : "done", links: res.links },
      ]);
      setLiveAnnouncement(res.reply);
      inputRef.current?.focus();
    } catch (error) {
      const msg = callableErrorMessage(error, "That did not go through. Please try again.");
      // "Already handled" and "expired" cannot be retried; anything else leaves the buttons available.
      const code = (error as { code?: string } | undefined)?.code ?? "";
      const final = code.includes("failed-precondition") || code.includes("not-found");
      setActionState(action.id, final ? "failed" : "waiting");
      setMessages((prev) => [...prev, { id: `e_${Date.now()}`, role: "assistant", text: msg, kind: "answer" }]);
      setLiveAnnouncement(`Error: ${msg}`);
      if (!final) focusActionRef.current = action.id;
    }
  };

  const cancelDraft = () => {
    setPendingDraft(null);
    setIdempotencyKey(makeIdempotencyKey());
    setErrorState(null);
    const notice = "Cancelled the unfinished Autopilot draft. Nothing was saved.";
    setMessages((prev) => [
      ...prev,
      { id: `cancel_${Date.now()}`, role: "assistant", kind: "cancelled", text: notice },
    ]);
    setLiveAnnouncement(notice);
  };

  const collectedSummary: string[] = [];
  if (pendingDraft?.name) collectedSummary.push(`Name: ${pendingDraft.name}`);
  if (pendingDraft?.role) collectedSummary.push(`Role: ${pendingDraft.role}`);
  if (pendingDraft?.targetAudience) collectedSummary.push(`Audience: ${pendingDraft.targetAudience}`);
  if (pendingDraft?.topics?.length) collectedSummary.push(`Topics: ${pendingDraft.topics.join(", ")}`);
  if (pendingDraft?.tone) collectedSummary.push(`Tone: ${pendingDraft.tone}`);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-dvh w-full flex-col gap-0 border-border bg-card p-0 sm:max-w-[440px]"
        onCloseAutoFocus={(event) => {
          // Put focus back where it came from (the launcher button unmounts while the panel is open, so look it up).
          event.preventDefault();
          const opener = openerRef.current;
          const target = opener && opener.isConnected && opener.id !== ASK_LINKEDLOOM_LAUNCHER_ID ? opener : document.getElementById(ASK_LINKEDLOOM_LAUNCHER_ID);
          if (target) target.focus();
          else requestAnimationFrame(() => document.getElementById(ASK_LINKEDLOOM_LAUNCHER_ID)?.focus());
        }}
      >
        <SheetHeader className="space-y-1.5 border-b border-border px-4 pb-3 pt-2 pr-14 text-left sm:px-5 sm:pr-14">
          <div className="flex h-8 items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MessageSquare className="size-4" aria-hidden="true" />
            </span>
            <SheetTitle className="text-base font-semibold text-foreground">Ask LinkedLoom</SheetTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={newChat}
              disabled={busy || !messages.some((m) => m.id !== "welcome")}
              className="ml-auto h-8 gap-1.5 px-2.5 text-xs"
            >
              <SquarePen className="size-3.5" aria-hidden="true" />
              New chat
            </Button>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Help with LinkedLoom, your posts{AUTOPILOT_AVAILABLE ? " and Autopilot" : ""}. Anything that publishes asks you to confirm first.
          </SheetDescription>
        </SheetHeader>

        {/* Polite live region for screen readers */}
        <div role="status" aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </div>

        {/* Starter quick prompts */}
        {!messages.some((m) => m.role === "user") && (
          <div className="flex flex-wrap gap-2 border-b border-border bg-muted/30 px-4 py-2.5 sm:px-5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={busy}
                onClick={() => void sendMessage(prompt)}
                className="min-h-9 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Active pending draft status (guided Autopilot setup) */}
        {pendingDraft && (
          <div className="border-b border-border bg-accent/40 px-4 py-2.5 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">Autopilot draft in progress</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={cancelDraft}
                disabled={busy}
                className="h-8 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="mr-1 size-3.5" aria-hidden="true" />
                Cancel draft
              </Button>
            </div>
            {collectedSummary.length > 0 && (
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                {collectedSummary.join(" · ")}
              </p>
            )}
          </div>
        )}

        {/* Messages */}
        <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={msg.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={
                  msg.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-primary-foreground"
                    : "max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm border border-border bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground"
                }
              >
                <p className="whitespace-pre-line">{msg.text}</p>
                {msg.pendingAction && (
                  <div
                    role="group"
                    aria-labelledby={`ask-action-${msg.pendingAction.id}`}
                    className="space-y-2 rounded-xl border border-border bg-card p-3"
                  >
                    <p id={`ask-action-${msg.pendingAction.id}`} className="text-sm font-semibold text-foreground">
                      {msg.pendingAction.title}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{msg.pendingAction.consequence}</p>
                    {msg.actionState === "waiting" || msg.actionState === "working" ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          data-confirm-for={msg.pendingAction.id}
                          disabled={msg.actionState === "working" || busy}
                          onClick={() => void resolveAction(msg.pendingAction!, "confirm")}
                          className="h-9 text-xs"
                        >
                          {msg.actionState === "working" ? (
                            <>
                              <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                              Working…
                            </>
                          ) : (
                            "Confirm"
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={msg.actionState === "working" || busy}
                          onClick={() => void resolveAction(msg.pendingAction!, "cancel")}
                          className="h-9 text-xs"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-muted-foreground">{msg.actionState ? ACTION_STATE_LABEL[msg.actionState] : null}</p>
                    )}
                  </div>
                )}
                {msg.links && msg.links.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {msg.links.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => onOpenChange(false)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {link.label}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {askMutation.isPending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-background px-3.5 py-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Thinking…
              </div>
            </div>
          )}

          {errorState && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-foreground"
            >
              <p>{errorState.message}</p>
              <div className="flex flex-wrap gap-2">
                {errorState.outOfCredits && (
                  <>
                    <Button asChild size="sm" className="h-9 text-xs">
                      <Link href={Routes.SETTINGS_AI_KEYS} onClick={() => onOpenChange(false)}>Add an AI key</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-9 text-xs">
                      <Link href={Routes.SETTINGS_CONTACT} onClick={() => onOpenChange(false)}>Contact us</Link>
                    </Button>
                  </>
                )}
                {!errorState.outOfCredits && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void sendMessage(errorState.retryMessage, { isRetry: true })}
                  className="h-9 text-xs"
                >
                  <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
                  Retry
                </Button>
                )}
                {pendingDraft && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={cancelDraft}
                    className="h-9 text-xs text-destructive"
                  >
                    Cancel draft
                  </Button>
                )}
              </div>
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-border bg-card p-3 sm:p-4"
        >
          <label htmlFor="ask-linkedloom-input" className="sr-only">
            Message Ask LinkedLoom
          </label>
          <div className="flex items-end gap-2 rounded-xl">
            <Textarea
              ref={inputRef}
              id="ask-linkedloom-input"
              rows={1}
              value={input}
              maxLength={2000}
              disabled={askMutation.isPending}
              placeholder="Ask a question, or say what you'd like to do"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              className="max-h-36 min-h-11 flex-1 resize-none rounded-xl py-[11px] text-sm leading-[22px]"
            />
            <Button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label="Send message"
              className="size-11 shrink-0 rounded-xl p-0"
            >
              <Send className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
