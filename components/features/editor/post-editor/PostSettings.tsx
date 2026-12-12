import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, CalendarClock, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"

interface PostSettingsProps {
    date: Date | undefined
    setDate: (val: Date | undefined) => void
    /** "HH:mm", 24-hour, in the viewer's time zone. */
    time: string
    setTime: (val: string) => void
    timeZone: string
    /** Why the chosen moment can't be used (shown inline), or null. */
    error: string | null
    /** Shown above the buttons, e.g. a LinkedIn connection reminder. */
    notice?: React.ReactNode
    saving: boolean
    confirmLabel: string
    confirmDisabled: boolean
    onConfirm: () => void
    onCancel: () => void
}

/** "Publish date and time" panel. Opens when the user chooses to schedule (or arrives with a date from the calendar). */
export function PostSettings({ date, setDate, time, setTime, timeZone, error, notice, saving, confirmLabel, confirmDisabled, onConfirm, onCancel }: PostSettingsProps) {
    const id = React.useId()
    const today = React.useMemo(() => {
        const value = new Date()
        value.setHours(0, 0, 0, 0)
        return value
    }, [])

    return (
        <Card className="rounded-xl border border-primary/30 bg-card p-4 shadow-none md:p-5" role="region" aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-semibold text-foreground"><CalendarClock className="h-4 w-4 text-primary" />Publish date and time</h2>
            <p className="mt-1 text-xs text-muted-foreground">The post goes out on LinkedIn at this time. Times are in {timeZone}. You can edit or unschedule it until then.</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
                <div>
                    <Label htmlFor={`${id}-date`} className="mb-1.5 block text-xs font-medium text-foreground">Date</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button id={`${id}-date`} variant="outline" disabled={saving} className="h-10 w-full justify-start rounded-lg text-left text-sm font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {date ? format(date, "EEE, MMM d, yyyy") : "Pick a date"}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto border-border bg-popover p-3 text-popover-foreground" align="start">
                            <Calendar mode="single" selected={date} onSelect={setDate} defaultMonth={date} initialFocus className="text-popover-foreground" disabled={(d) => d < today} />
                        </PopoverContent>
                    </Popover>
                </div>
                <div>
                    <Label htmlFor={`${id}-time`} className="mb-1.5 block text-xs font-medium text-foreground">Time</Label>
                    <Input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={saving} className="h-10 rounded-lg text-sm" aria-describedby={error ? `${id}-error` : undefined} />
                </div>
            </div>

            {error && <p id={`${id}-error`} role="alert" className="mt-2 text-xs font-medium text-destructive">{error}</p>}
            {notice && <div className="mt-3">{notice}</div>}

            <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={onConfirm} disabled={confirmDisabled || saving} className="h-10 rounded-lg px-4 text-sm font-semibold">
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarClock className="mr-2 h-4 w-4" />}{confirmLabel}
                </Button>
                <Button variant="ghost" onClick={onCancel} disabled={saving} className="h-10 rounded-lg px-3 text-sm">Not now</Button>
            </div>
        </Card>
    )
}
