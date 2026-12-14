"use client";

import { useState, type KeyboardEvent } from "react";
import { ArrowBigUp, Globe, Heart, MessageCircle, Repeat2, Share2, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { SAMPLE_STORY } from "./sample-story";

export type SocialPlatform = "linkedin" | "x" | "reddit";

export const SOCIAL_PLATFORMS: readonly { id: SocialPlatform; label: string }[] = [
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "reddit", label: "Reddit" },
] as const;

interface SocialPostPreviewProps {
  content: string;
  compact?: boolean;
  defaultPlatform?: SocialPlatform;
  platform?: SocialPlatform;
  onPlatformChange?: (platform: SocialPlatform) => void;
  hashtags?: readonly string[];
  className?: string;
}

export function SocialPostPreview({
  content,
  compact = false,
  defaultPlatform = "linkedin",
  platform: controlledPlatform,
  onPlatformChange,
  hashtags = SAMPLE_STORY.hashtags,
  className,
}: SocialPostPreviewProps) {
  const [internalPlatform, setInternalPlatform] = useState<SocialPlatform>(defaultPlatform);
  const activePlatform = controlledPlatform ?? internalPlatform;

  const setPlatform = (next: SocialPlatform) => {
    if (controlledPlatform === undefined) setInternalPlatform(next);
    onPlatformChange?.(next);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    const last = SOCIAL_PLATFORMS.length - 1;
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % SOCIAL_PLATFORMS.length
        : event.key === "ArrowLeft"
          ? (index - 1 + SOCIAL_PLATFORMS.length) % SOCIAL_PLATFORMS.length
          : event.key === "Home"
            ? 0
            : last;
    const next = SOCIAL_PLATFORMS[nextIndex];
    setPlatform(next.id);
    const parent = event.currentTarget.parentElement;
    parent?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };

  const paragraphs = content
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  const headline = content.split("\n")[0]?.trim() || SAMPLE_STORY.topic;
  const redditBody = paragraphs.slice(1).join("\n\n") || content;
  const xLead = paragraphs.slice(0, 2).join("\n\n");
  const isXThread = content.length > 280;

  return (
    <div className={cn("flex flex-col rounded-xl border border-border bg-card text-card-foreground", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div
          role="tablist"
          aria-label="Preview platform"
          className="inline-flex rounded-lg border border-border bg-background p-0.5"
        >
          {SOCIAL_PLATFORMS.map((item, idx) => {
            const selected = item.id === activePlatform;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setPlatform(item.id)}
                onKeyDown={(event) => onTabKeyDown(event, idx)}
                className={cn(
                  "min-h-8 rounded-md px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-teal-wash text-teal-ink"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">
          {activePlatform === "linkedin" ? "Feed preview" : activePlatform === "x" ? (isXThread ? "Thread (2)" : "Post preview") : "r/SaaS"}
        </span>
      </div>

      <div role="tabpanel" aria-label={`${activePlatform} post preview`} className={cn("flex-1", compact ? "p-3.5" : "p-4")}>
        {activePlatform === "linkedin" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-wash text-[12px] font-semibold text-teal-ink"
              >
                {SAMPLE_STORY.authorInitials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold leading-tight text-foreground">
                  {SAMPLE_STORY.authorName}
                </p>
                <p className="inline-flex items-center gap-1 truncate text-[11.5px] text-muted-foreground">
                  <span>{SAMPLE_STORY.personaRole}</span>
                  <span aria-hidden="true">·</span>
                  <Globe className="size-3 shrink-0" aria-hidden="true" />
                </p>
              </div>
            </div>

            <div className={cn("whitespace-pre-line text-foreground", compact ? "text-[12.5px] leading-relaxed" : "text-[13.5px] leading-relaxed")}>
              {compact ? paragraphs.slice(0, 2).join("\n\n") : content}
              {compact && paragraphs.length > 2 && (
                <span className="ml-1 font-medium text-muted-foreground">…see more</span>
              )}
            </div>

            {!compact && hashtags.length > 0 && (
              <p className="text-[12px] font-medium text-teal-ink">{hashtags.join(" ")}</p>
            )}

            <div
              aria-hidden="true"
              className="flex items-center justify-between border-t border-border pt-2.5 text-[11.5px] text-muted-foreground"
            >
              <span className="inline-flex items-center gap-1">
                <ThumbsUp className="size-3.5" /> Like
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="size-3.5" /> Comment
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 className="size-3.5" /> Repost
              </span>
              <span className="inline-flex items-center gap-1">
                <Share2 className="size-3.5" /> Send
              </span>
            </div>
          </div>
        )}

        {activePlatform === "x" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-wash text-[11.5px] font-semibold text-teal-ink"
                >
                  {SAMPLE_STORY.authorInitials}
                </span>
                <div>
                  <p className="text-[13px] font-semibold leading-tight text-foreground">{SAMPLE_STORY.authorName}</p>
                  <p className="text-[11.5px] text-muted-foreground">@mayachen · Scheduled</p>
                </div>
              </div>
              {isXThread && (
                <span className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                  1/2
                </span>
              )}
            </div>

            <div className={cn("whitespace-pre-line text-foreground", compact ? "text-[12.5px] leading-relaxed" : "text-[13.5px] leading-relaxed")}>
              {xLead}
            </div>

            <div
              aria-hidden="true"
              className="flex items-center justify-between border-t border-border pt-2.5 text-[11.5px] text-muted-foreground"
            >
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="size-3.5" /> 14
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 className="size-3.5" /> 28
              </span>
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3.5" /> 192
              </span>
              <span className="font-mono text-[11px]">{Math.min(xLead.length, 280)}/280</span>
            </div>
          </div>
        )}

        {activePlatform === "reddit" && (
          <div className="flex gap-2.5">
            <div
              aria-hidden="true"
              className="flex flex-col items-center gap-0.5 rounded-lg border border-border bg-background px-1.5 py-2 text-[11px] font-medium text-muted-foreground"
            >
              <ArrowBigUp className="size-4 text-teal-ink" />
              <span>48</span>
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-[11.5px] text-muted-foreground">
                <span className="font-semibold text-foreground">r/SaaS</span> · Posted by u/mayachen · just now
              </p>
              <p className="text-[13.5px] font-semibold leading-snug text-foreground">{headline}</p>
              <p className={cn("whitespace-pre-line text-muted-foreground", compact ? "line-clamp-3 text-[12px] leading-relaxed" : "text-[13px] leading-relaxed")}>
                {redditBody}
              </p>
              <div
                aria-hidden="true"
                className="flex items-center gap-4 pt-1 text-[11.5px] font-medium text-muted-foreground"
              >
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="size-3.5" /> 12 Comments
                </span>
                <span className="inline-flex items-center gap-1">
                  <Share2 className="size-3.5" /> Share
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
