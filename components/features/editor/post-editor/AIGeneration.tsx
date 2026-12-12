import * as React from "react"
import { Wand2, RefreshCw, ChevronDown } from "lucide-react"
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

interface AIGenerationProps {
    open: boolean
    setOpen: (val: boolean) => void
    topic: string
    setTopic: (val: string) => void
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
    topic,
    setTopic,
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
                        <span className="block text-xs text-muted-foreground">Optional. Give a topic and AI drafts the post into the editor.</span>
                    </span>
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
                <div id={panelId} className="space-y-4 border-t border-border px-4 pb-4 pt-4 md:px-5">
                    <div>
                        <Label htmlFor={`${panelId}-topic`} className="mb-1.5 block text-xs font-medium text-foreground">Topic <span className="font-normal text-muted-foreground">(needed to generate)</span></Label>
                        <Textarea
                            id={`${panelId}-topic`}
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            placeholder="e.g. What we learned leading a remote team for a year"
                            className="min-h-16 w-full resize-none rounded-lg text-[13px]"
                        />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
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
                        <div>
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
                        </div>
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
                                <Toggle label="Add more from yourself" hint="Expand with original ideas and elaboration." checked={creativeExpansion} onChange={setCreativeExpansion} />
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button onClick={handleGenerate} disabled={generating || !topic.trim()} className="h-10 rounded-lg px-4 text-sm font-semibold">
                            {generating ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                            {generating ? "Generating…" : "Generate draft"}
                        </Button>
                        <span className="text-xs text-muted-foreground">
                            {!topic.trim() ? "Add a topic to generate." : hasContent ? "Replaces the text in the editor." : "The draft appears in the editor for you to edit."}
                        </span>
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
