import * as React from "react"
import { Textarea } from "@/components/ui/textarea"

interface EditorTextAreaProps {
    id: string
    platformLabel: string
    content: string
    setContent: (val: string) => void
    maxLimit: number
}

/** The post itself: the main surface of Content Studio, first in reading and keyboard order. One character counter. */
export function EditorTextArea({ id, platformLabel, content, setContent, maxLimit }: EditorTextAreaProps) {
    const isOverLimit = content.length > maxLimit;
    const progressPercentage = Math.min(100, (content.length / maxLimit) * 100);
    const counterId = `${id}-counter`;

    return (
        <div className="flex h-full flex-col">
            <label htmlFor={id} className="mb-2 text-sm font-semibold text-foreground">Post text</label>
            <Textarea
                id={id}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                aria-describedby={counterId}
                aria-invalid={isOverLimit || undefined}
                placeholder={`Write your ${platformLabel} post here, or use Write with AI below.`}
                className="min-h-[320px] w-full flex-1 resize-y rounded-lg p-4 text-[14px] leading-[1.65] md:p-5"
            />
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
                <div className={`h-full transition-all ${isOverLimit ? "bg-destructive" : "bg-primary"}`} style={{ width: `${progressPercentage}%` }} />
            </div>
            <p id={counterId} aria-live="polite" className={`mt-1.5 text-right text-xs font-medium tabular-nums ${isOverLimit ? "text-destructive" : "text-muted-foreground"}`}>
                {content.length.toLocaleString()} / {maxLimit.toLocaleString()}{isOverLimit ? ` · ${(content.length - maxLimit).toLocaleString()} over the limit` : ""}
            </p>
        </div>
    )
}
