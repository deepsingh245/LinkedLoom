import * as React from "react"
import { Sparkles, Wand2, RefreshCw, X, Upload, Image as ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

interface VisualAssetProps {
    imagePrompt: string
    setImagePrompt: (val: string) => void
    enhancingPrompt: boolean
    generatingImage: boolean
    content: string
    topic: string
    handleEnhancePrompt: () => void
    handleGenerateImageWithContext: () => void
    referenceImageUrl: string | null
    setReferenceImageUrl: (val: string | null) => void
    onReferenceUploadClick: () => void
    imageUrl: string | null
    setImageUrl: (val: string | null) => void
    handleGenerateImage: () => void
}

export function VisualAsset({
    imagePrompt,
    setImagePrompt,
    enhancingPrompt,
    generatingImage,
    content,
    topic,
    handleEnhancePrompt,
    handleGenerateImageWithContext,
    referenceImageUrl,
    setReferenceImageUrl,
    onReferenceUploadClick,
    imageUrl,
    setImageUrl,
    handleGenerateImage,
}: VisualAssetProps) {
    return (
        <div className="animate-in fade-in slide-in-from-top-2 duration-300 rounded-lg border border-border p-4">
            <h3 className="mb-4 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-[#357d72]" />
                Generate an image with AI
            </h3>
            
            <div className="mb-3.5">
                <Label htmlFor="image-prompt" className="text-[12.5px] text-muted-foreground mb-1.5 block font-medium">Image Prompt (Optional)</Label>
                <div className="flex flex-col gap-2">
                    <Textarea
                        id="image-prompt"
                        value={imagePrompt}
                        onChange={(e) => setImagePrompt(e.target.value)}
                        placeholder="Describe the image you want..."
                        className="min-h-20 flex-1 resize-none rounded-lg border border-[#dfe5e7] bg-white px-3 py-2.5 text-xs text-[#303a40] outline-none transition placeholder:text-muted-foreground focus:border-[#79a99e] focus:ring-1 focus:ring-[#357d72]"
                    />
                    <div className="flex gap-2">
                        <Button
                            onClick={handleEnhancePrompt}
                            disabled={enhancingPrompt || generatingImage || (!imagePrompt.trim() && !content.trim() && !topic.trim())}
                            variant="outline"
                            className="h-9 rounded-lg border-[#dfe5e7] bg-white px-3 text-[10px] font-medium text-muted-foreground hover:border-[#b9d1ca] hover:bg-[#f3f7f5] hover:text-[#357d72]"
                        >
                            {enhancingPrompt ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                            <span>Enhance</span>
                        </Button>
                        <Button
                            onClick={handleGenerateImageWithContext}
                            disabled={generatingImage || enhancingPrompt || !content.trim()}
                            variant="outline"
                            className="h-9 rounded-lg border-[#dfe5e7] bg-white px-3 text-[10px] font-medium text-muted-foreground hover:border-[#b9d1ca] hover:bg-[#f3f7f5] hover:text-[#357d72]"
                            title="Get context from post and generate image"
                        >
                            {generatingImage ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                            <span>Get context from post</span>
                        </Button>
                    </div>
                </div>
            </div>

            {/* Reference Image Section */}
            <div className="mb-4">
                <Label className="text-[12.5px] text-muted-foreground mb-2 block font-medium">Reference Image (AI Context)</Label>
                {referenceImageUrl ? (
                    <div className="relative group rounded-lg overflow-hidden border border-border aspect-video w-1/2">
                        <img src={referenceImageUrl} alt="Reference context" loading="lazy" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center">
                            <Button 
                                onClick={() => setReferenceImageUrl(null)}
                                variant="destructive"
                                size="icon"
                                className="h-8 w-8 rounded-lg"
                            aria-label="Remove reference image"
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Button
                        onClick={onReferenceUploadClick}
                        disabled={generatingImage}
                        variant="outline"
                        className="h-9 rounded-lg border-[#dfe5e7] bg-white px-3 text-[10px] text-muted-foreground hover:border-[#b9d1ca]"
                    >
                        <Upload className="mr-2 h-3.5 w-3.5" />
                        Upload AI Context Image
                    </Button>
                )}
            </div>

            {imageUrl ? (
                <div className="relative group mb-4 rounded-xl overflow-hidden border border-border aspect-video">
                    <img src={imageUrl} alt="Generated asset" loading="lazy" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <Button 
                            onClick={handleGenerateImage}
                            disabled={generatingImage}
                            variant="secondary"
                            size="sm"
                            className="bg-white/10 hover:bg-white/20 text-white border-none rounded-lg h-8"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${generatingImage ? 'animate-spin' : ''}`} />
                            {generatingImage ? "Generating..." : "Regenerate"}
                        </Button>
                        <Button 
                            onClick={() => setImageUrl(null)}
                            variant="destructive"
                            size="icon"
                            className="h-8 w-8 rounded-lg"
                        aria-label="Remove generated image"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="flex gap-2">
                    <Button 
                        variant="outline"
                        onClick={handleGenerateImage} 
                        disabled={generatingImage || (!topic.trim() && !content.trim() && !imagePrompt.trim())}
                        className="h-10 flex-1 rounded-lg border border-[#dfe5e7] bg-[#f6f8f7] px-4 text-xs font-medium text-[#46515a] hover:border-[#b9d1ca] hover:bg-[#eef5f2] disabled:opacity-50"
                    >
                        {generatingImage ? <RefreshCw className="mr-2 h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="mr-2 h-3.5 w-3.5 text-[#357d72]" />}
                        {generatingImage ? "Generating..." : "Generate AI Image"}
                    </Button>
                </div>
            )}
        </div>
    )
}
