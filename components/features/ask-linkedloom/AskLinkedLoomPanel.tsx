"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "@/lib/use-router";
import { ArrowUpRight, Loader2, MessageSquare, RotateCcw, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/providers/auth-provider";
import { browserTimeZone } from "@/lib/autopilot/persona-draft";
import { callableErrorMessage } from "@/lib/firebase/errors";
import { useAskLinkedLoom } from "@/lib/query/hooks/use-ask-linkedloom";
import { autopilotPersonaRoute } from "@/lib/routes";
import { successToast } from "@/lib/toast";
import type { AskConversationMessage, AskPendingDraft } from "@/types/ask-linkedloom";

export const ASK_LINKEDLOOM_OPEN_EVENT = "linkedloom:open-ask";

export function requestOpenAskLinkedLoom() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ASK_LINKEDLOOM_OPEN_EVENT));
  }
}

const STARTER_PROMPTS = [
  "How does Autopilot work?",
  "Help me make an Autopilot",
] as const;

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
  text: "Ask how LinkedLoom works, or tell me to create an Autopilot draft. New drafts are saved paused with manual approval so nothing runs automatically.",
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
  const [input, setInput] = useState("");
  const [pendingDraft, setPendingDraft] = useState<AskPendingDraft | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());
  const [errorState, setErrorState] = useState<{ message: string; retryMessage: string } | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const askMutation = useAskLinkedLoom(user?.uid);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Clear pending creation state whenever the active user or workspace changes.
  const [lastWorkspace, setLastWorkspace] = useState<string | undefined>(activeWorkspace);
  if (activeWorkspace !== lastWorkspace) {
    setLastWorkspace(activeWorkspace);
    setPendingDraft(null);
    setIdempotencyKey(makeIdempotencyKey());
    setErrorState(null);
    setMessages([WELCOME_MESSAGE]);
  }

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages, errorState]);

  const sendMessage = async (rawText: string, options?: { isRetry?: boolean }) => {
    const text = rawText.trim();
    if (!text || askMutation.isPending) return;

    setErrorState(null);
    if (!options?.isRetry) {
      setInput("");
      setMessages((prev) => [
        ...prev,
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
      });

      setPendingDraft(res.pendingDraft);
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
        },
      ]);
      setLiveAnnouncement(res.reply);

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
      setErrorState({ message: msg, retryMessage: text });
      setLiveAnnouncement(`Error: ${msg}`);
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
      >
        <SheetHeader className="border-b border-border px-4 py-3.5 pr-12 text-left sm:px-5">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MessageSquare className="size-4" aria-hidden="true" />
            </span>
            <SheetTitle className="text-base font-semibold text-foreground">Ask LinkedLoom</SheetTitle>
            <Badge variant="outline" className="text-[10px]">v1</Badge>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Product help and guided Autopilot draft setup (saved paused until you activate it).
          </SheetDescription>
        </SheetHeader>

        {/* Polite live region for screen readers */}
        <div role="status" aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </div>

        {/* Starter quick prompts */}
        <div className="flex flex-wrap gap-2 border-b border-border bg-muted/30 px-4 py-2.5 sm:px-5">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={askMutation.isPending}
              onClick={() => void sendMessage(prompt)}
              className="min-h-9 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Active pending draft status */}
        {pendingDraft && (
          <div className="border-b border-border bg-accent/40 px-4 py-2.5 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">Autopilot draft in progress</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={cancelDraft}
                disabled={askMutation.isPending}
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
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={askMutation.isPending}
                  onClick={() => void sendMessage(errorState.retryMessage, { isRetry: true })}
                  className="h-9 text-xs"
                >
                  <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
                  Retry
                </Button>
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
            Ask LinkedLoom a question or describe an Autopilot persona draft
          </label>
          <div className="flex items-end gap-2">
            <Textarea
              ref={inputRef}
              id="ask-linkedloom-input"
              rows={2}
              value={input}
              maxLength={2000}
              disabled={askMutation.isPending}
              placeholder="Ask a question or type: Make me an Autopilot..."
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              className="min-h-[44px] flex-1 resize-none rounded-xl text-sm"
            />
            <Button
              type="submit"
              disabled={!input.trim() || askMutation.isPending}
              aria-label="Send message"
              className="h-11 shrink-0 rounded-xl px-4"
            >
              <Send className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
