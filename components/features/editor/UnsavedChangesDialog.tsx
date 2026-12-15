import { Loader2 } from "lucide-react"

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

interface UnsavedChangesDialogProps {
    open: boolean
    /** False when there's nothing to save (for example the text was cleared): only Discard and Keep editing are offered. */
    canSave: boolean
    saving: boolean
    saveLabel: string
    onSave: () => void
    onDiscard: () => void
    onStay: () => void
}

/** Asked when someone tries to leave the post editor with changes that were never saved. */
export function UnsavedChangesDialog({ open, canSave, saving, saveLabel, onSave, onDiscard, onStay }: UnsavedChangesDialogProps) {
    return (
        <AlertDialog open={open} onOpenChange={(next) => { if (!next && !saving) onStay() }}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
                    <AlertDialogDescription>
                        {canSave
                            ? "Save this post before you leave, or discard your changes. Discarding can't be undone."
                            : "Leaving now discards your changes. Discarding can't be undone."}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <AlertDialogCancel asChild>
                        <Button type="button" variant="outline" disabled={saving}>Keep editing</Button>
                    </AlertDialogCancel>
                    <Button type="button" variant="outline" onClick={onDiscard} disabled={saving} className="text-destructive hover:text-destructive">Discard changes</Button>
                    {canSave && (
                        <Button type="button" onClick={onSave} disabled={saving}>
                            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}{saveLabel}
                        </Button>
                    )}
                </div>
            </AlertDialogContent>
        </AlertDialog>
    )
}
