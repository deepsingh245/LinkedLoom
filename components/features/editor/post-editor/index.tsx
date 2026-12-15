"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useRouter } from "@/lib/use-router"
import { Routes } from "@/lib/routes"
import { mergePreferences } from "@/lib/preferences"
import { Bot, CalendarClock, Loader2, Save, Send } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs } from "@/components/ui/tabs"
import { SharedAlertDialog } from "@/components/shared/SharedAlertDialog"

import { successToast, dangerToast } from "@/lib/toast"
import { useAuth } from "@/components/providers/auth-provider"
import { PostPreview } from "../PostPreview"
import { Post, type PublishPlatform } from "@/types"
import { httpsCallable } from "firebase/functions"
import { functions } from "@/lib/firebase"
import { FirebaseFunctions } from "@/lib/firebase/functions"
import { callableErrorMessage } from "@/lib/firebase/errors"
import { uploadPostAttachment } from "@/lib/firebase/storage"
import { useCreatePost, useUpdatePost, useSchedulePost } from "@/lib/query/hooks/use-posts"
import { usePublishPostById } from "@/lib/query/hooks/use-publishing"
import { normalizeStatus } from "@/lib/posts/status"
import { EDITOR_HANDOFF_KEY } from "@/lib/posts/open-in-editor"
import { parseDayKey, viewerTimeZone } from "@/lib/calendar/dates"
import { editorActions, LINKEDIN_MAX_LENGTH, momentFrom, scheduleProblem } from "@/lib/posts/editor-rules"
import { editorSnapshot, hasUnsavedChanges } from "@/lib/posts/unsaved"
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard"

import { AIGeneration, AI_LIMITS, type AiMode } from "./AIGeneration"
import { VisualAsset } from "./VisualAsset"
import { PostSettings } from "./PostSettings"
import { EditorTextArea } from "./EditorTextArea"
import { PlatformTabs } from "./PlatformTabs"
import { ImageSection } from "./ImageSection"
import { UnsavedChangesDialog } from "../UnsavedChangesDialog"

const DEFAULT_TIME = "09:00";

/** Convert a base64 data URI to a Blob for uploading to Storage */
function base64ToBlob(dataUri: string): Blob {
    const [meta, base64] = dataUri.split(",");
    const mime = meta.match(/:(.*?);/)?.[1] || "image/png";
    const byteString = atob(base64);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mime });
}

const pad = (value: number) => String(value).padStart(2, "0");
const formatMoment = (value: Date) => value.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** What the editor needs to remember about a post opened from Posts or Calendar. */
interface LoadedPost {
    id: string
    status: string
    source?: string
    scheduledFor?: Date
}

export function PostEditor() {
    const { user, profile } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const timeZone = viewerTimeZone();
    const editorId = React.useId();

    const [content, setContent] = React.useState("")
    const [topic, setTopic] = React.useState("")
    const [tone, setTone] = React.useState("professional")
    const [length, setLength] = React.useState([800])
    const [aiOpen, setAiOpen] = React.useState(false)
    const [aiMode, setAiMode] = React.useState<AiMode>("topic")
    const [aiUndo, setAiUndo] = React.useState<{ previous: string; generated: string } | null>(null)

    const [scheduling, setScheduling] = React.useState(false)
    const [date, setDate] = React.useState<Date | undefined>()
    const [time, setTime] = React.useState(DEFAULT_TIME)

    const [generating, setGenerating] = React.useState(false)
    const [generatingImage, setGeneratingImage] = React.useState(false)
    const [enhancingPrompt, setEnhancingPrompt] = React.useState(false)
    const [activePlatform, setActivePlatform] = React.useState<string>("linkedin")
    const [confirmPublish, setConfirmPublish] = React.useState(false)
    const [persisting, setPersisting] = React.useState(false)

    // Start from the tone chosen in Preferences (once, when the profile arrives).
    const toneFromPrefs = React.useRef(false)
    React.useEffect(() => {
        const preferred = profile?.preferences?.ai?.defaultTone
        if (!toneFromPrefs.current && preferred) {
            toneFromPrefs.current = true
            setTone(preferred.toLowerCase())
        }
    }, [profile?.preferences?.ai?.defaultTone])

    const createMutation = useCreatePost();
    const updateMutation = useUpdatePost(user?.uid);
    const scheduleMutation = useSchedulePost(user?.uid);
    const publishMutation = usePublishPostById(user?.uid);
    const saving = persisting || createMutation.isPending || updateMutation.isPending || scheduleMutation.isPending || publishMutation.isPending;

    const [excludeIcons, setExcludeIcons] = React.useState(false)
    const [creativeExpansion, setCreativeExpansion] = React.useState(false)
    const [showAdvanced, setShowAdvanced] = React.useState(false)

    const connectedPlatforms = React.useMemo(() => {
        const list = [];
        if (profile?.linkedin) list.push("linkedin");
        if (profile?.twitter || profile?.x) list.push("x");
        if (profile?.reddit) list.push("reddit");
        return list.length > 0 ? list : ["linkedin"];
    }, [profile]);

    React.useEffect(() => {
        if (connectedPlatforms.length > 0 && !connectedPlatforms.includes(activePlatform)) {
            setActivePlatform(connectedPlatforms[0]);
        }
    }, [connectedPlatforms, activePlatform]);

    const [subreddit, setSubreddit] = React.useState("")

    const [imagePrompt, setImagePrompt] = React.useState("")
    const [imageUrl, setImageUrl] = React.useState<string | null>(null)
    const [referenceImageUrl, setReferenceImageUrl] = React.useState<string | null>(null)
    const [referenceImageBase64, setReferenceImageBase64] = React.useState<string | null>(null)
    const [showImageOptions, setShowImageOptions] = React.useState(false)
    const [uploading, setUploading] = React.useState(false)
    const [loaded, setLoaded] = React.useState<LoadedPost | null>(null)
    const editingPostId = loaded?.id ?? null
    // What was last saved (or loaded), to tell whether leaving would lose anything.
    const [savedSnapshot, setSavedSnapshot] = React.useState(() => editorSnapshot({ content: "", subreddit: "", imageUrl: null }))
    const fileInputRef = React.useRef<HTMLInputElement>(null)
    const referenceFileInputRef = React.useRef<HTMLInputElement>(null)

    // A post opened with Edit (Posts / Calendar) arrives through localStorage; a day picked in the calendar arrives as ?date=yyyy-mm-dd.
    const requestedDay = searchParams.get("date")
    React.useEffect(() => {
        // One-time hydration from navigation state.
        try {
            const saved = localStorage.getItem(EDITOR_HANDOFF_KEY);
            if (saved) {
                localStorage.removeItem(EDITOR_HANDOFF_KEY);
                const draft = JSON.parse(saved);
                if (draft.content) setContent(draft.content);
                if (draft.tone) setTone(draft.tone.toLowerCase());
                if (draft.topic) setTopic(draft.topic);
                if (draft.subreddit) setSubreddit(draft.subreddit);
                if (draft.imageUrl) setImageUrl(draft.imageUrl);
                setSavedSnapshot(editorSnapshot({ content: draft.content || "", subreddit: draft.subreddit || "", imageUrl: draft.imageUrl || null }));
                if (draft.id) {
                    const scheduledFor = draft.scheduledFor ? new Date(draft.scheduledFor) : undefined;
                    const validSchedule = scheduledFor && !Number.isNaN(scheduledFor.getTime()) ? scheduledFor : undefined;
                    setLoaded({ id: String(draft.id), status: normalizeStatus(draft.status), source: draft.source, scheduledFor: validSchedule });
                    if (validSchedule) {
                        setDate(new Date(validSchedule.getFullYear(), validSchedule.getMonth(), validSchedule.getDate()));
                        setTime(`${pad(validSchedule.getHours())}:${pad(validSchedule.getMinutes())}`);
                    }
                }
                return;
            }
        } catch (e) {
            console.error("Failed to load draft:", e);
        }
        const day = parseDayKey(requestedDay);
        if (day) {
            setDate(day);
            setScheduling(true);
        }
    }, [requestedDay]);

    const loadedStatus = loaded?.status;
    const isScheduledPost = loadedStatus === "SCHEDULED" || loadedStatus === "RETRY_PENDING";
    // Approved Autopilot posts are rescheduled from the Autopilot inbox so the draft and the post stay in sync.
    const lockedByAutopilot = loaded?.source === "autopilot" && (isScheduledPost || loadedStatus === "MISSED");
    const targetPlatform: PublishPlatform = activePlatform === "reddit" ? "reddit" : "linkedin";
    const platformLabel = targetPlatform === "reddit" ? "Reddit" : "LinkedIn";
    const targetConnected = targetPlatform === "reddit" ? !!profile?.reddit : !!profile?.linkedin;
    const hasText = content.trim().length > 0;
    const scheduledMoment = momentFrom(date, time);
    const scheduleError = scheduleProblem(date, time);
    // Why each action is unavailable, said where the user looks (rules in lib/posts/editor-rules.ts).
    const { canSchedule, canPublish, blockedReason } = editorActions({ content, lockedByAutopilot, targetConnected });

    // Undo for "Write with AI": offered until the user changes the AI's text.
    const canUndoAi = !!aiUndo && content === aiUndo.generated;
    const undoAi = () => {
        if (!aiUndo) return;
        setContent(aiUndo.previous);
        setAiUndo(null);
    }

    const handleGenerate = async () => {
        const rephrasing = aiMode === "rephrase";
        const text = rephrasing ? content.trim() : topic.trim();
        if (!text) return dangerToast(rephrasing ? "Write some text in the editor to rephrase." : "Add a topic to generate a draft.");
        if (text.length > (rephrasing ? AI_LIMITS.rephraseMaxChars : AI_LIMITS.topicMaxChars)) {
            return dangerToast(rephrasing ? `Text to rephrase can be up to ${AI_LIMITS.rephraseMaxChars} characters.` : `Keep the topic under ${AI_LIMITS.topicMaxChars} characters.`);
        }

        setGenerating(true)
        try {
            const generatePost = httpsCallable(functions, FirebaseFunctions.GENERATE_POST);

            const result = await generatePost({
                mode: aiMode,
                text,
                tone,
                length: length[0],
                excludeIcons,
                creativeExpansion,
                language: mergePreferences(profile?.preferences).ai.language,
                autoHashtags: mergePreferences(profile?.preferences).ai.autoHashtags
            });

            const data = result.data as { content: string };
            if (data.content) {
                setAiUndo({ previous: content, generated: data.content });
                setContent(data.content);
                successToast(rephrasing ? "Text rephrased. Use Undo to get yours back." : "Draft generated. Edit it in the post text.")
            } else {
                throw new Error("No content received");
            }
        } catch (error) {
            console.error("Generate failed:", error)
            dangerToast(callableErrorMessage(error, "Failed to generate content."))
        } finally {
            setGenerating(false)
        }
    }

    const handleGenerateImage = async () => {
        const prompt = imagePrompt.trim() || content.trim() || topic.trim();
        if (!prompt) return dangerToast("Describe the image, or write some post text first.");

        setGeneratingImage(true)
        try {
            const generateImage = httpsCallable(functions, FirebaseFunctions.GENERATE_IMAGE);
            const finalPrompt = prompt.length > 500 ? prompt.substring(0, 500) + "..." : prompt;

            const result = await generateImage({
                prompt: finalPrompt,
                referenceImage: referenceImageBase64
            });

            const data = result.data as { imageUrl: string };
            if (data.imageUrl) {
                setImageUrl(data.imageUrl);
                successToast("Image generated.")
            } else {
                throw new Error("No image URL received");
            }
        } catch (error) {
            console.error("Image generation failed:", error)
            dangerToast(callableErrorMessage(error, "Failed to generate image."))
        } finally {
            setGeneratingImage(false)
        }
    }

    const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user?.uid) return;

        if (!file.type.startsWith("image/")) {
            return dangerToast("Please select an image file.");
        }
        if (file.size > 5 * 1024 * 1024) {
            return dangerToast("Image must be under 5MB.");
        }

        setUploading(true);
        try {
            const url = await uploadPostAttachment(user.uid, file);
            setImageUrl(url);
            setShowImageOptions(false);
            successToast("Image added.");
        } catch (error) {
            console.error("Upload failed:", error);
            dangerToast("Failed to upload image.");
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    }

    const handleReferenceImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !user?.uid) return;

        if (!file.type.startsWith("image/")) {
            return dangerToast("Please select an image file.");
        }
        if (file.size > 5 * 1024 * 1024) {
            return dangerToast("Image must be under 5MB.");
        }

        setGeneratingImage(true);
        try {
            const reader = new FileReader();
            const base64Promise = new Promise<string>((resolve) => {
                reader.onload = () => resolve(reader.result as string);
                reader.readAsDataURL(file);
            });
            const base64 = await base64Promise;
            setReferenceImageBase64(base64);

            const url = await uploadPostAttachment(user.uid, file);
            setReferenceImageUrl(url);
            successToast("Reference image added. AI will use it as context.");
        } catch (error) {
            console.error("Reference upload failed:", error);
            dangerToast("Failed to upload reference image.");
        } finally {
            setGeneratingImage(false);
            if (referenceFileInputRef.current) referenceFileInputRef.current.value = "";
        }
    }

    const handleEnhancePrompt = async () => {
        const prompt = imagePrompt.trim() || content.trim() || topic.trim();
        if (!prompt) return dangerToast("Enter a prompt to enhance.");

        setEnhancingPrompt(true);
        try {
            const enhance = httpsCallable(functions, FirebaseFunctions.ENHANCE_IMAGE_PROMPT);
            const result = await enhance({ prompt });
            const data = result.data as { enhancedPrompt: string };
            if (data.enhancedPrompt) {
                setImagePrompt(data.enhancedPrompt);
                successToast("Prompt enhanced.");
            }
        } catch (error) {
            console.error("Enhance prompt failed:", error);
            dangerToast(callableErrorMessage(error, "Failed to enhance prompt."));
        } finally {
            setEnhancingPrompt(false);
        }
    }

    const handleGenerateImageWithContext = async () => {
        if (!content.trim()) return dangerToast("Write some post text first to give the image context.");

        setGeneratingImage(true);
        try {
            const enhance = httpsCallable(functions, FirebaseFunctions.ENHANCE_IMAGE_PROMPT);
            const result = await enhance({ prompt: content.trim() });
            const enhanceData = result.data as { enhancedPrompt: string };

            if (enhanceData.enhancedPrompt) {
                setImagePrompt(enhanceData.enhancedPrompt);

                const generateImage = httpsCallable(functions, FirebaseFunctions.GENERATE_IMAGE);
                const finalPrompt = enhanceData.enhancedPrompt.length > 500
                    ? enhanceData.enhancedPrompt.substring(0, 500) + "..."
                    : enhanceData.enhancedPrompt;

                const genResult = await generateImage({
                    prompt: finalPrompt,
                    referenceImage: referenceImageBase64
                });
                const genData = genResult.data as { imageUrl: string };

                if (genData.imageUrl) {
                    setImageUrl(genData.imageUrl);
                    successToast("Image generated from your post.");
                } else {
                    throw new Error("No image URL received");
                }
            } else {
                throw new Error("Failed to get context-based prompt");
            }
        } catch (error) {
            console.error("Context-based image generation failed:", error);
            dangerToast(callableErrorMessage(error, "Failed to generate image from context."));
        } finally {
            setGeneratingImage(false);
        }
    }

    const uploadImageIfNeeded = async (): Promise<string | null> => {
        if (!imageUrl || !user?.uid) return null;
        if (!imageUrl.startsWith("data:image")) return imageUrl;

        try {
            const blob = base64ToBlob(imageUrl);
            const file = new File([blob], `ai-generated-${Date.now()}.png`, { type: "image/png" });
            return await uploadPostAttachment(user.uid, file);
        } catch (error) {
            dangerToast("Couldn't upload the image. Your text is still here; try again or remove the image.");
            throw error;
        }
    }

    /**
     * Save the editor into a post and return its id: updates the post being edited (keeping its status and
     * scheduled time), otherwise creates a DRAFT. Every action below goes through here, so a post is never duplicated.
     */
    const persistPost = async (): Promise<string> => {
        if (!user?.uid) throw new Error("User not authenticated");
        const storageUrl = await uploadImageIfNeeded();
        if (storageUrl && storageUrl !== imageUrl) setImageUrl(storageUrl);
        const fields: Partial<Post> = {
            content,
            platforms: [targetPlatform],
            tone: tone.toUpperCase(),
            mediaUrls: storageUrl ? [storageUrl] : [],
            imageUrl: storageUrl || null,
            // Firestore rejects `undefined` values.
            ...(subreddit.trim() ? { subreddit: subreddit.trim() } : {}),
        };
        const savedAs = editorSnapshot({ content, subreddit, imageUrl: storageUrl || null });
        if (editingPostId) {
            await updateMutation.mutateAsync({ postId: editingPostId, data: fields });
            setSavedSnapshot(savedAs);
            return editingPostId;
        }
        const created = await createMutation.mutateAsync({
            ...fields,
            status: "DRAFT",
            user_id: user.uid,
            date: new Date().toISOString(),
            linkedinUrn: "",
            versions: [],
        });
        const id = String(created.id);
        setLoaded({ id, status: "DRAFT", source: "manual" });
        setSavedSnapshot(savedAs);
        return id;
    }

    const run = async (action: () => Promise<void>) => {
        setPersisting(true);
        try {
            await action();
        } catch (error) {
            // Mutation hooks already explain failures; keep anything else visible too.
            console.error("Post action failed:", error);
        } finally {
            setPersisting(false);
        }
    }

    const handleSave = () => run(async () => {
        if (!hasText) return;
        const wasEditing = !!editingPostId;
        await persistPost();
        successToast(wasEditing ? (isScheduledPost ? "Changes saved. The scheduled time is unchanged." : "Changes saved.") : "Draft saved. Find it under Posts → Drafts.");
    })

    const handleSchedule = () => run(async () => {
        if (!canSchedule || scheduleError || !scheduledMoment) return;
        const postId = await persistPost();
        await scheduleMutation.mutateAsync({ postId, scheduledFor: scheduledMoment.toISOString() });
        successToast(`Scheduled for ${formatMoment(scheduledMoment)} (${timeZone}).`);
        router.push(`${Routes.SCHEDULE}?tab=scheduled`);
    })

    const handlePublishNow = () => run(async () => {
        if (!canPublish) return;
        // Save first, so the post is kept even if publishing fails.
        const postId = await persistPost();
        const outcome = await publishMutation.mutateAsync(postId);
        if (outcome.status === "PUBLISHED") router.push(`${Routes.SCHEDULE}?tab=published`);
        else setLoaded((current) => current ? { ...current, status: normalizeStatus(outcome.status) } : current);
    })

    const saveLabel = editingPostId ? "Save changes" : "Save draft";

    // Leaving with unsaved work (a link, the Back button, closing the tab) asks first: save, discard or keep editing.
    const dirty = hasUnsavedChanges({
        current: editorSnapshot({ content, subreddit, imageUrl }),
        saved: savedSnapshot,
        isExistingPost: !!editingPostId,
        hasText,
        hasImage: !!imageUrl,
    });
    const leaveGuard = useUnsavedChangesGuard(dirty);
    const saveAndLeave = () => run(async () => {
        await persistPost();
        successToast(editingPostId ? "Changes saved." : "Draft saved. Find it under Posts → Drafts.");
        leaveGuard.proceed();
    });
    const statusLine = editingPostId
        ? isScheduledPost && loaded?.scheduledFor
            ? `Scheduled for ${formatMoment(loaded.scheduledFor)} (${timeZone}). Changes aren't saved until you press Save changes.`
            : "Editing a saved post. Changes aren't saved until you press Save changes."
        : "Not saved yet. Nothing is saved until you press Save draft.";

    const preview = (user || profile) && (
        <PostPreview
            platform={activePlatform}
            content={content}
            image={imageUrl || undefined}
            user={profile ? {
                displayName: profile.displayName || null,
                photoURL: profile.photoURL || null
            } : user}
        />
    );

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-5 text-foreground md:space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-foreground md:text-[30px]">Content Studio</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Write a {platformLabel} post, preview it, then save, schedule or publish it.</p>
                </div>
                <p className="text-xs text-muted-foreground sm:max-w-sm sm:text-right" aria-live="polite">{statusLine}</p>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] xl:gap-5">
                {/* Writing column: the post first, helpers after it. */}
                <div className="flex min-w-0 flex-col gap-4">
                    <Card className="rounded-xl border border-border bg-card p-4 shadow-none md:p-5">
                        {connectedPlatforms.length > 1 && (
                            <Tabs value={activePlatform} onValueChange={setActivePlatform} className="mb-4">
                                <PlatformTabs connectedPlatforms={connectedPlatforms} activePlatform={activePlatform} setActivePlatform={setActivePlatform} />
                            </Tabs>
                        )}
                        <EditorTextArea id={editorId} platformLabel={platformLabel} content={content} setContent={setContent} maxLimit={LINKEDIN_MAX_LENGTH} />
                        {targetPlatform === "reddit" && (
                            <div className="mt-4">
                                <Label htmlFor={`${editorId}-subreddit`} className="mb-1.5 block text-xs font-medium text-foreground">Subreddit <span className="font-normal text-muted-foreground">(optional)</span></Label>
                                <Input id={`${editorId}-subreddit`} value={subreddit} onChange={(e) => setSubreddit(e.target.value)} placeholder="e.g. r/entrepreneurship" disabled={saving} className="h-10 rounded-lg text-sm" />
                                <p className="mt-1 text-[11px] text-muted-foreground">Leave blank to post to your Reddit profile (u/username).</p>
                            </div>
                        )}
                    </Card>

                    <AIGeneration
                        open={aiOpen}
                        setOpen={setAiOpen}
                        mode={aiMode}
                        setMode={setAiMode}
                        topic={topic}
                        setTopic={setTopic}
                        contentLength={content.trim().length}
                        canUndo={canUndoAi}
                        onUndo={undoAi}
                        tone={tone}
                        setTone={setTone}
                        length={length}
                        setLength={setLength}
                        excludeIcons={excludeIcons}
                        setExcludeIcons={setExcludeIcons}
                        creativeExpansion={creativeExpansion}
                        setCreativeExpansion={setCreativeExpansion}
                        showAdvanced={showAdvanced}
                        setShowAdvanced={setShowAdvanced}
                        generating={generating}
                        hasContent={hasText}
                        handleGenerate={handleGenerate}
                    />

                    <ImageSection
                        imageUrl={imageUrl}
                        onRemoveImage={() => setImageUrl(null)}
                        onUploadClick={() => fileInputRef.current?.click()}
                        uploading={uploading}
                        saving={saving}
                        showGenerator={showImageOptions}
                        setShowGenerator={setShowImageOptions}
                        generator={
                            <VisualAsset
                                imagePrompt={imagePrompt}
                                setImagePrompt={setImagePrompt}
                                enhancingPrompt={enhancingPrompt}
                                generatingImage={generatingImage}
                                content={content}
                                topic={topic}
                                handleEnhancePrompt={handleEnhancePrompt}
                                handleGenerateImageWithContext={handleGenerateImageWithContext}
                                referenceImageUrl={referenceImageUrl}
                                setReferenceImageUrl={setReferenceImageUrl}
                                onReferenceUploadClick={() => referenceFileInputRef.current?.click()}
                                imageUrl={imageUrl}
                                setImageUrl={setImageUrl}
                                handleGenerateImage={handleGenerateImage}
                            />
                        }
                    />
                    <input ref={fileInputRef} type="file" accept="image/*" onChange={handleMediaUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
                    <input ref={referenceFileInputRef} type="file" accept="image/*" onChange={handleReferenceImageUpload} className="hidden" aria-hidden="true" tabIndex={-1} />

                    {scheduling && !lockedByAutopilot && (
                        <PostSettings
                            date={date}
                            setDate={setDate}
                            time={time}
                            setTime={setTime}
                            timeZone={timeZone}
                            error={scheduleError}
                            notice={!targetConnected ? (
                                <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-xs text-orange-800 dark:text-orange-200">
                                    {platformLabel} isn&apos;t connected. <Link href={Routes.SETTINGS_CONNECTIONS} className="font-semibold underline underline-offset-2">Connect {platformLabel}</Link> before this time, or the post can&apos;t go out.
                                </p>
                            ) : blockedReason ? <p className="text-xs text-muted-foreground">{blockedReason}</p> : null}
                            saving={saving}
                            confirmLabel={scheduledMoment && !scheduleError ? `Schedule for ${formatMoment(scheduledMoment)}` : "Schedule post"}
                            confirmDisabled={!canSchedule || !!scheduleError}
                            onConfirm={handleSchedule}
                            onCancel={() => setScheduling(false)}
                        />
                    )}

                    <div className="space-y-2 rounded-xl border border-border bg-card p-4 md:p-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <Button variant="outline" onClick={handleSave} disabled={saving || !hasText} className="h-10 rounded-lg px-4 text-sm">
                                {saving && !scheduleMutation.isPending && !publishMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{saveLabel}
                            </Button>
                            {!scheduling && !lockedByAutopilot && (
                                <Button variant="outline" onClick={() => setScheduling(true)} disabled={saving || !canSchedule} className="h-10 rounded-lg px-4 text-sm">
                                    <CalendarClock className="mr-2 h-4 w-4" />{isScheduledPost ? "Change time" : "Schedule post"}
                                </Button>
                            )}
                            <Button onClick={() => setConfirmPublish(true)} disabled={saving || !canPublish} className="h-10 rounded-lg px-4 text-sm font-semibold sm:ml-auto">
                                {publishMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Publish now
                            </Button>
                        </div>
                        <p className="text-xs text-muted-foreground" aria-live="polite">
                            {blockedReason ?? (!targetConnected ? (
                                <>To publish now, <Link href={Routes.SETTINGS_CONNECTIONS} className="font-semibold text-primary underline underline-offset-2">connect {platformLabel}</Link>. Your text stays here; save it as a draft in the meantime.</>
                            ) : isScheduledPost ? "Save changes keeps the scheduled time. Change time picks a new one." : "Save draft keeps it unscheduled. Schedule post picks a date and time. Publish now posts it right away.")}
                        </p>
                        {lockedByAutopilot && (
                            <Link href={Routes.AUTOPILOT_DRAFTS} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><Bot className="h-3.5 w-3.5" />Open the Autopilot inbox</Link>
                        )}
                    </div>
                </div>

                {/* Preview: beside the editor on wide screens, after the actions on narrow ones. */}
                <section aria-labelledby={`${editorId}-preview`} className="min-w-0 xl:sticky xl:top-0 xl:self-start">
                    <Card className="rounded-xl border border-border bg-muted/40 p-4 shadow-none md:p-5">
                        <div className="mb-3 flex items-baseline justify-between gap-2">
                            <h2 id={`${editorId}-preview`} className="text-sm font-semibold text-foreground">{platformLabel} preview</h2>
                            <span className="text-[11px] text-muted-foreground">How it will look · not editable</span>
                        </div>
                        <div className="rounded-lg border border-border bg-background p-3">{preview}</div>
                    </Card>
                </section>
            </div>

            <UnsavedChangesDialog
                open={leaveGuard.pending !== null}
                canSave={hasText}
                saving={saving}
                saveLabel={saveLabel}
                onSave={saveAndLeave}
                onDiscard={leaveGuard.proceed}
                onStay={leaveGuard.stay}
            />

            <SharedAlertDialog
                open={confirmPublish}
                onOpenChange={setConfirmPublish}
                title={`Publish to ${platformLabel} now?`}
                description={`This posts it on your ${platformLabel} profile right away. LinkedLoom saves it first, so the post is kept if publishing fails. You can't unpublish it from LinkedLoom.`}
                confirmText="Publish now"
                onConfirm={handlePublishNow}
            />
        </div>
    )
}
