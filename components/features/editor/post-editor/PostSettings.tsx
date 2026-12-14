import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, CalendarClock, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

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
    const [datePickerOpen, setDatePickerOpen] = React.useState(false)
    const [storedHour, storedMinute] = time.split(":").map(Number)
    const hour24 = Number.isInteger(storedHour) && storedHour >= 0 && storedHour <= 23 ? storedHour : 9
    const minute = Number.isInteger(storedMinute) && storedMinute >= 0 && storedMinute <= 59 ? storedMinute : 0
    const period = hour24 < 12 ? "AM" : "PM"
    const hour12 = hour24 % 12 || 12
    const pad = (value: number) => String(value).padStart(2, "0")
    const updateTime = (hour: number, mins: number, meridiem: string) => {
        setTime(`${pad((hour % 12) + (meridiem === "PM" ? 12 : 0))}:${pad(mins)}`)
    }
    const today = React.useMemo(() => {
        const value = new Date()
        value.setHours(0, 0, 0, 0)
        return value
    }, [])

    return (
        <Card className="rounded-xl border border-primary/30 bg-card p-4 shadow-none md:p-5" role="region" aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-semibold text-foreground"><CalendarClock className="h-4 w-4 text-primary" />Publish date and time</h2>
            <p className="mt-1 text-xs text-muted-foreground">The post goes out on LinkedIn at this time. Times are in {timeZone}. You can edit or unschedule it until then.</p>

            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
                <div>
                    <Label htmlFor={`${id}-date`} className="mb-1.5 block text-xs font-medium text-foreground">Date</Label>
                    <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                        <PopoverTrigger asChild>
                            <Button id={`${id}-date`} variant="outline" disabled={saving} className="h-10 w-full justify-start rounded-lg text-left text-sm font-normal">
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {date ? format(date, "EEE, MMM d, yyyy") : "Pick a date"}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[280px] border-border bg-popover p-3 text-popover-foreground" align="start">
                            <Calendar mode="single" selected={date} onSelect={(value) => { setDate(value); if (value) setDatePickerOpen(false) }} defaultMonth={date} initialFocus className="w-full bg-transparent p-0 text-popover-foreground" disabled={(d) => d < today} />
                        </PopoverContent>
                    </Popover>
                </div>
                <div>
                    <span id={`${id}-time-label`} className="mb-1.5 block text-xs font-medium text-foreground">Time</span>
                    <div role="group" aria-labelledby={`${id}-time-label`} aria-describedby={error ? `${id}-error` : undefined} className="grid grid-cols-[1fr_1fr_1.2fr] gap-1.5">
                        <Select value={pad(hour12)} onValueChange={(value) => updateTime(Number(value), minute, period)} disabled={saving}>
                            <SelectTrigger aria-label="Hour" className="min-w-0 px-2"><SelectValue /></SelectTrigger>
                            <SelectContent position="item-aligned" className="max-h-64">{Array.from({ length: 12 }, (_, index) => pad(index + 1)).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={pad(minute)} onValueChange={(value) => updateTime(hour12, Number(value), period)} disabled={saving}>
                            <SelectTrigger aria-label="Minute" className="min-w-0 px-2"><SelectValue /></SelectTrigger>
                            <SelectContent position="item-aligned" className="max-h-64">{Array.from({ length: 60 }, (_, index) => pad(index)).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={period} onValueChange={(value) => updateTime(hour12, minute, value)} disabled={saving}>
                            <SelectTrigger aria-label="AM or PM" className="min-w-0 px-2"><SelectValue /></SelectTrigger>
                            <SelectContent position="item-aligned"><SelectItem value="AM">AM</SelectItem><SelectItem value="PM">PM</SelectItem></SelectContent>
                        </Select>
                    </div>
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
