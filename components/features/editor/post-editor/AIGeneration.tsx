import * as React from "react"
import { Wand2, RefreshCw, ChevronDown, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Card } from "@/components/ui/card"
import { LINKEDIN_MAX_LENGTH } from "@/lib/posts/editor-rules"

export type AiMode = "topic" | "rephrase"

/** Same limits as the server (functions/src/editor/post-prompt.ts). */
export const AI_LIMITS = { topicMaxChars: 2000, rephraseMaxChars: LINKEDIN_MAX_LENGTH } as const

const MODES: { value: AiMode; label: string }[] = [
    { value: "topic", label: "From a topic" },
    { value: "rephrase", label: "Rephrase my text" },
]

interface AIGenerationProps {
    open: boolean
    setOpen: (val: boolean) => void
    mode: AiMode
    setMode: (val: AiMode) => void
    topic: string
    setTopic: (val: string) => void
    /** Trimmed length of the text in the editor (what rephrase works on). */
    contentLength: number
    /** True while the editor still holds the AI's last result, so it can be undone. */
    canUndo: boolean
    onUndo: () => void
    tone: string
    setTone: (val: string) => void
    length: number[]
    setLength: (val: number[]) => void
    excludeIcons: boolean
    setExcludeIcons: (val: boolean) => void
    creativeExpansion: boolean
    setCreativeExpansion: (val: boolean) => void
    showAdvanced: boolean
    setShowAdvanced: (val: boolean) => void
    generating: boolean
    /** True when the editor already has text that generating would replace. */
    hasContent: boolean
    handleGenerate: () => void
}

/** Optional helper beside the editor. Its topic is only needed to generate; manual writing never needs it. */
export function AIGeneration({
    open,
    setOpen,
    mode,
    setMode,
    topic,
    setTopic,
    contentLength,
    canUndo,
    onUndo,
    tone,
    setTone,
    length,
    setLength,
    excludeIcons,
    setExcludeIcons,
    creativeExpansion,
    setCreativeExpansion,
    showAdvanced,
    setShowAdvanced,
    generating,
    hasContent,
    handleGenerate,
}: AIGenerationProps) {
    const panelId = React.useId()
    const rephrasing = mode === "rephrase"
    const topicLength = topic.trim().length
    const topicTooLong = topicLength > AI_LIMITS.topicMaxChars
    const textTooLong = contentLength > AI_LIMITS.rephraseMaxChars
    const blocked = rephrasing ? contentLength === 0 || textTooLong : topicLength === 0 || topicTooLong
    const hint = rephrasing ?
        (contentLength === 0 ? "Write your post in the editor first." :
            textTooLong ? `Shorten your text to ${AI_LIMITS.rephraseMaxChars} characters to rephrase it.` :
                "Rewrites the text in the editor. Your meaning stays the same.") :
        (topicLength === 0 ? "Add a topic to generate." :
            topicTooLong ? `Keep the topic under ${AI_LIMITS.topicMaxChars} characters.` :
                hasContent ? "Replaces the text in the editor." : "The draft appears in the editor for you to edit.")

    return (
        <Card className="rounded-xl border border-border bg-card shadow-none">
            <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(!open)}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:px-5"
            >
                <span className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Wand2 className="h-4 w-4" /></span>
                    <span>
                        <span className="block text-sm font-semibold text-foreground">Write with AI</span>
                        <span className="block text-xs text-muted-foreground">Optional. Draft a post from a topic, or rephrase what you wrote.</span>
                    </span>
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
                <div id={panelId} className="space-y-4 border-t border-border px-4 pb-4 pt-4 md:px-5">
                    <div role="radiogroup" aria-label="What should AI do?" onKeyDown={(event) => {
                        const index = MODES.findIndex((m) => m.value === mode);
                        const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
                        if (!step) return;
                        event.preventDefault();
                        const next = MODES[(index + step + MODES.length) % MODES.length];
                        setMode(next.value);
                        (event.currentTarget.querySelector(`[data-mode="${next.value}"]`) as HTMLElement | null)?.focus();
                    }} className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
                        {MODES.map((m) => (
                            <button
                                key={m.value}
                                type="button"
                                role="radio"
                                data-mode={m.value}
                                aria-checked={mode === m.value}
                                tabIndex={mode === m.value ? 0 : -1}
                                onClick={() => setMode(m.value)}
                                className={`min-h-9 rounded-md px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${mode === m.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>

                    {!rephrasing && (
                        <div>
                            <Label htmlFor={`${panelId}-topic`} className="mb-1.5 flex items-baseline justify-between text-xs font-medium text-foreground">
                                <span>Topic <span className="font-normal text-muted-foreground">(needed to generate)</span></span>
                                <span className={`font-normal tabular-nums ${topicTooLong ? "text-destructive" : "text-muted-foreground"}`}>
                                    {topicLength}/{AI_LIMITS.topicMaxChars}
                                </span>
                            </Label>
                            <Textarea
                                id={`${panelId}-topic`}
                                value={topic}
                                maxLength={AI_LIMITS.topicMaxChars}
                                onChange={(e) => setTopic(e.target.value)}
                                placeholder="e.g. What we learned leading a remote team for a year"
                                className="min-h-16 w-full resize-none rounded-lg text-[13px]"
                            />
                        </div>
                    )}

                    <div className={`grid gap-4 ${rephrasing ? "" : "sm:grid-cols-2"}`}>
                        <div>
                            <Label className="mb-1.5 block text-xs font-medium text-foreground">Tone</Label>
                            <Select value={tone} onValueChange={setTone}>
                                <SelectTrigger className="h-10 w-full rounded-lg text-xs" aria-label="Tone">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="border-border bg-card text-foreground">
                                    <SelectItem value="professional">Professional</SelectItem>
                                    <SelectItem value="casual">Casual</SelectItem>
                                    <SelectItem value="viral">Viral / Hook-heavy</SelectItem>
                                    <SelectItem value="storytelling">Storytelling</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {!rephrasing && <div>
                            <Label className="mb-3 flex items-center justify-between text-xs font-medium text-foreground">
                                <span>Length (characters)</span>
                                <input
                                    type="number"
                                    min={100}
                                    max={3000}
                                    value={length[0]}
                                    aria-label="Length in characters"
                                    onChange={(e) => {
                                        const val = Math.max(100, Math.min(3000, parseInt(e.target.value) || 100));
                                        setLength([val]);
                                    }}
                                    className="w-20 rounded-md border border-border bg-background px-2 py-0.5 text-right text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
                                />
                            </Label>
                            <Slider value={length} onValueChange={setLength} min={100} max={3000} step={50} className="w-full" aria-label="Length" />
                        </div>}
                    </div>

                    <div>
                        <button
                            type="button"
                            aria-expanded={showAdvanced}
                            onClick={() => setShowAdvanced(!showAdvanced)}
                            className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted/40 hover:text-foreground"
                        >
                            <span>Advanced options</span>
                            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${showAdvanced ? "rotate-180" : ""}`} />
                        </button>
                        {showAdvanced && (
                            <div className="mt-2 space-y-3.5 rounded-lg border border-border p-3.5">
                                <Toggle label="Don't include emojis" hint="Write in text only, with no icons." checked={excludeIcons} onChange={setExcludeIcons} />
                                {!rephrasing && <Toggle label="Add more from yourself" hint="Expand with original ideas and elaboration." checked={creativeExpansion} onChange={setCreativeExpansion} />}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button onClick={handleGenerate} disabled={generating || blocked} className="h-10 rounded-lg px-4 text-sm font-semibold">
                            {generating ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                            {generating ? (rephrasing ? "Rephrasing…" : "Generating…") : (rephrasing ? "Rephrase text" : "Generate draft")}
                        </Button>
                        {canUndo && !generating && (
                            <Button type="button" variant="outline" onClick={onUndo} className="h-10 rounded-lg px-3 text-sm">
                                <Undo2 className="mr-1.5 h-4 w-4" />
                                Undo
                            </Button>
                        )}
                        <span className="text-xs text-muted-foreground" aria-live="polite">{hint}</span>
                    </div>
                </div>
            )}
        </Card>
    )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-foreground">{label}</span>
                <span className="text-[11px] leading-tight text-muted-foreground">{hint}</span>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                onClick={() => onChange(!checked)}
                className={`relative h-5 w-9 min-w-9 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${checked ? "bg-primary" : "border border-border bg-secondary"}`}
            >
                <span className={`absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-all duration-300 ${checked ? "translate-x-4" : "translate-x-0"}`} />
            </button>
        </div>
    )
}
