import * as React from "react"
import { ImageIcon, RefreshCw, Sparkles, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

interface ImageSectionProps {
    imageUrl: string | null
    onRemoveImage: () => void
    onUploadClick: () => void
    uploading: boolean
    saving: boolean
    showGenerator: boolean
    setShowGenerator: (value: boolean) => void
    /** The AI image generator (VisualAsset), shown when the user picks "Generate with AI". */
    generator: React.ReactNode
}

/** "Add image": upload a picture or generate one with AI, beside the post text. */
export function ImageSection({ imageUrl, onRemoveImage, onUploadClick, uploading, saving, showGenerator, setShowGenerator, generator }: ImageSectionProps) {
    return (
        <Card className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-none md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><ImageIcon className="h-4 w-4" /></span>
                    <div>
                        <h2 className="text-sm font-semibold text-foreground">Add image</h2>
                        <p className="text-xs text-muted-foreground">Optional. One image, up to 5 MB.</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={onUploadClick} disabled={saving || uploading} className="h-9 rounded-lg px-3 text-xs">
                        {uploading ? <RefreshCw className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-2 h-3.5 w-3.5" />}Upload image
                    </Button>
                    <Button type="button" variant={showGenerator ? "secondary" : "outline"} aria-expanded={showGenerator} onClick={() => setShowGenerator(!showGenerator)} disabled={saving} className="h-9 rounded-lg px-3 text-xs">
                        <Sparkles className="mr-2 h-3.5 w-3.5" />Generate with AI
                    </Button>
                </div>
            </div>

            {imageUrl && !showGenerator && (
                <div className="relative w-full max-w-sm overflow-hidden rounded-lg border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element -- data URIs and Storage URLs */}
                    <img src={imageUrl} alt="Image attached to this post" className="aspect-video w-full object-cover" />
                    <Button type="button" size="icon" variant="destructive" onClick={onRemoveImage} aria-label="Remove image" className="absolute right-2 top-2 h-8 w-8 rounded-lg">
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            )}

            {showGenerator && generator}
        </Card>
    )
}
