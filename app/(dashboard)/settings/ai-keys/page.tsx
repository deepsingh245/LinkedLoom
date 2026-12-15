"use client"

import { useState } from "react"
import { KeyRound, Plus, RefreshCw, Star, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useAuth } from "@/components/providers/auth-provider"
import { SettingsSubpage } from "@/components/features/settings/SettingsSubpage"
import { useAddAIConnection, useAIConnections, useCreditWallet, useRevokeAIConnection, useSetDefaultAIConnection, useTestAIConnection } from "@/lib/query/hooks/use-ai-billing"
import { Routes } from "@/lib/routes"
import Link from "next/link"
import { QueryError } from "@/components/features/autopilot/QueryError"
import type { AIConnection, AIProviderId } from "@/types/ai"

const providerName = (p: AIProviderId) => (p === "openai" ? "OpenAI" : "Google Gemini")

function AddKeyDialog({ open, onOpenChange, userId }: { open: boolean; onOpenChange: (v: boolean) => void; userId?: string }) {
    const add = useAddAIConnection(userId)
    const [provider, setProvider] = useState<AIProviderId>("gemini")
    const [label, setLabel] = useState("")
    const [apiKey, setApiKey] = useState("")

    const close = (v: boolean) => {
        if (!v) {
            setApiKey("")
            setLabel("")
        }
        onOpenChange(v)
    }

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add your own API key</DialogTitle>
                    <DialogDescription>
                        We check the key, store it encrypted in Google Cloud Secret Manager and never show it again. Only the last 4 characters are kept for display.
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="space-y-4"
                    onSubmit={async (e) => {
                        e.preventDefault()
                        try {
                            await add.mutateAsync({ provider, label: label || providerName(provider), apiKey })
                            close(false)
                        } catch {
                            // toasted by the hook
                        }
                    }}
                >
                    <div className="space-y-2">
                        <Label htmlFor="key-provider">Provider</Label>
                        <Select value={provider} onValueChange={(v) => setProvider(v as AIProviderId)}>
                            <SelectTrigger id="key-provider"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="gemini">Google Gemini</SelectItem>
                                <SelectItem value="openai" disabled>OpenAI (coming soon)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="key-label">Label</Label>
                        <Input id="key-label" maxLength={40} placeholder={`My ${providerName(provider)} key`} value={label} onChange={(e) => setLabel(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="api-key">API key</Label>
                        <Input
                            id="api-key"
                            type="password"
                            autoComplete="off"
                            spellCheck={false}
                            required
                            minLength={10}
                            maxLength={300}
                            aria-describedby="api-key-help"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                        />
                        <p id="api-key-help" className="text-xs text-muted-foreground">Stored encrypted and never shown again; only the last 4 characters are kept for display. At least 10 characters.</p>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => close(false)} disabled={add.isPending}>Cancel</Button>
                        <Button type="submit" disabled={add.isPending || apiKey.trim().length < 10}>
                            {add.isPending ? "Verifying..." : "Verify & save"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}

function ConnectionRow({ connection, userId }: { connection: AIConnection; userId?: string }) {
    const test = useTestAIConnection(userId)
    const revoke = useRevokeAIConnection(userId)
    const makeDefault = useSetDefaultAIConnection(userId)
    const [confirm, setConfirm] = useState(false)
    const busy = test.isPending || revoke.isPending || makeDefault.isPending
    const canBeDefault = connection.status === "active" && connection.provider === "gemini" && !connection.isDefault

    return (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
                <KeyRound className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground truncate">{connection.label}</p>
                        <Badge variant={connection.status === "active" ? "published" : "draft"}>
                            {connection.status === "active" ? "Working" : "Key rejected"}
                        </Badge>
                        {connection.isDefault && <Badge variant="scheduled">Default</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {providerName(connection.provider)} · <span aria-hidden="true">{connection.keyHint}</span><span className="sr-only">key ending in {connection.keyHint.replace(/[^\w]/g, "")}</span>
                        {connection.lastValidatedAt ? ` · checked ${connection.lastValidatedAt.toLocaleString()}` : ""}
                    </p>
                    {connection.lastError && <p className="text-xs text-destructive">{connection.lastError}</p>}
                </div>
            </div>
            <div className="flex flex-wrap gap-2">
                {canBeDefault && (
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => makeDefault.mutate(connection.id)}>
                        <Star className="mr-1 h-4 w-4" /> {makeDefault.isPending ? "Saving..." : "Make default"}
                    </Button>
                )}
                <Button variant="outline" size="sm" disabled={busy} onClick={() => test.mutate(connection.id)}>
                    <RefreshCw className="mr-1 h-4 w-4" /> {test.isPending ? "Testing..." : "Test"}
                </Button>
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirm(true)}>
                    <Trash2 className="mr-1 h-4 w-4" /> Remove
                </Button>
            </div>

            <AlertDialog open={confirm} onOpenChange={setConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove “{connection.label}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                            The key is deleted from Secret Manager. Personas using it follow the workspace default instead{connection.isDefault ? ", and your next working Gemini key becomes the default" : ""}.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => revoke.mutate(connection.id)}>Remove</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    )
}

export default function AIKeysPage() {
    const { user } = useAuth()
    const { data: connections = [], isLoading, error, refetch } = useAIConnections(user?.uid)
    const { data: wallet } = useCreditWallet(user?.uid)
    const [open, setOpen] = useState(false)
    const hasDefault = connections.some((c) => c.isDefault && c.status === "active")

    return (
        <SettingsSubpage
            title="AI keys"
            description="Add your own Google Gemini key to keep AI running after your free credits are used. OpenAI keys are coming soon."
        >

            <Card className="space-y-2 rounded-xl border border-[#e2e6ea] bg-white p-4 shadow-none">
                <h2 className="text-sm font-semibold text-[#283139]">How AI is paid for</h2>
                <ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
                    <li>Your free credits come first: {wallet ? <strong className="text-foreground">{wallet.available} available</strong> : "200 free every month"}. They refill to 200 on the 1st of each month.</li>
                    <li>When they run out, your <strong className="text-foreground">default key</strong> pays instead, for Autopilot, Create Post text and Ask. AI images always use credits. {hasDefault ? "" : "You have no default key yet."}</li>
                    <li>With no credits and no key, AI tasks pause. A persona can also use a specific key or credits only (set on the persona). Need more credits? <Link href={Routes.SETTINGS_CONTACT} className="font-semibold text-primary underline underline-offset-2">Contact us</Link>.</li>
                </ol>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2e6ea] bg-white p-4">
                <div>
                    <h2 className="text-sm font-semibold text-[#283139]">Your provider keys</h2>
                    <p className="mt-1 text-[11px] text-muted-foreground">Keys are encrypted and shown only as a masked hint.</p>
                </div>
                <Button onClick={() => setOpen(true)} disabled={connections.length >= 5} className="h-9 rounded-lg bg-[#357d72] px-3 text-xs text-white hover:bg-[#286c63]">
                    <Plus className="mr-2 h-4 w-4" /> Add key
                </Button>
            </div>

            {isLoading ? (
                <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
            ) : error ? (
                <QueryError what="your AI keys" error={error} onRetry={() => refetch()} />
            ) : connections.length === 0 ? (
                <Card className="p-10 text-center space-y-2">
                    <KeyRound className="mx-auto h-8 w-8 text-primary" />
                    <p className="font-medium text-foreground">No keys yet</p>
                    <p className="text-sm text-muted-foreground">Your free credits are used until you add a key. The first Gemini key you add becomes the default.</p>
                </Card>
            ) : (
                <div className="space-y-3">
                    {connections.map((c) => <ConnectionRow key={c.id} connection={c} userId={user?.uid} />)}
                </div>
            )}

            <AddKeyDialog open={open} onOpenChange={setOpen} userId={user?.uid} />
        </SettingsSubpage>
    )
}
