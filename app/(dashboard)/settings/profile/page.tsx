"use client"
import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { AlertTriangle, Check, Camera, Loader2, Globe, Pencil } from "lucide-react"
import { CONTACT_EMAIL } from "@/lib/contact"
import Link from "next/link"
import { Routes } from "@/lib/routes"
import { useAuth } from "@/components/providers/auth-provider"
import { updateUserProfile } from "@/lib/firebase/user"
import { dangerToast, successToast } from "@/lib/toast"
import { uploadProfilePhoto } from "@/lib/firebase/storage"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"

export default function ProfileSettingsPage() {
    const { profile } = useAuth()
    const [loading, setLoading] = useState(false)
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [isEditing, setIsEditing] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [formData, setFormData] = useState({
        displayName: "",
        jobTitle: "",
        company: "",
        location: "",
        bio: "",
        email: "",
        phone: "",
        website: "",
        twitter: "",
        linkedin: "",
        reddit: "",
        medium: "",
    })

    useEffect(() => {
        if (profile) {
            setFormData({
                displayName: profile.displayName || "",
                jobTitle: profile.jobTitle || "",
                company: profile.company || "",
                location: profile.location || "",
                bio: profile.bio || "",
                email: profile.email || "",
                phone: profile.phone || "",
                website: profile.website || "",
                twitter: profile.twitter || "",
                linkedin: profile.linkedin || "",
                reddit: profile.reddit || "",
                medium: profile.medium || "",
            })
        }
    }, [profile])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { id, value } = e.target
        setFormData(prev => ({ ...prev, [id]: value }))
    }

    const handleSave = async () => {
        if (!profile?.uid) return
        setLoading(true)
        try {
            await updateUserProfile(profile.uid, formData)
            successToast("Your changes have been saved successfully.")
            setIsEditing(false)
        } catch (error) {
            console.error(error)
            dangerToast("Failed to update profile. Please try again.")
        } finally {
            setLoading(false)
        }
    }

    const handleCancel = () => {
        if (profile) {
            setFormData({
                displayName: profile.displayName || "",
                jobTitle: profile.jobTitle || "",
                company: profile.company || "",
                location: profile.location || "",
                bio: profile.bio || "",
                email: profile.email || "",
                phone: profile.phone || "",
                website: profile.website || "",
                twitter: profile.twitter || "",
                linkedin: profile.linkedin || "",
                reddit: profile.reddit || "",
                medium: profile.medium || "",
            })
        }
        setIsEditing(false)
    }

    const handleUploadClick = () => {
        fileInputRef.current?.click()
    }

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file || !profile?.uid) return

        if (!file.type.startsWith("image/")) {
            return dangerToast("Please select an image file.")
        }
        if (file.size > 5 * 1024 * 1024) {
            return dangerToast("Image must be under 5MB.")
        }

        setUploading(true)
        try {
            const url = await uploadProfilePhoto(profile.uid, file)
            await updateUserProfile(profile.uid, { photoURL: url })
            successToast("Profile picture updated successfully!")
            setIsEditModalOpen(false)
        } catch (error) {
            console.error("Failed to upload photo:", error)
            dangerToast("Failed to upload photo.")
        } finally {
            setUploading(false)
            if (fileInputRef.current) fileInputRef.current.value = ""
        }
    }

    const handleRemovePhoto = async () => {
        if (!profile?.uid) return
        setUploading(true)
        try {
            await updateUserProfile(profile.uid, { photoURL: null })
            successToast("Profile picture removed.")
            setIsEditModalOpen(false)
        } catch (error) {
            console.error("Failed to remove photo:", error)
            dangerToast("Failed to remove profile picture.")
        } finally {
            setUploading(false)
        }
    }

    const initials = profile?.displayName 
        ? profile.displayName.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2)
        : profile?.email?.substring(0, 2).toUpperCase() || '??';

    return (
        <div className="space-y-6 text-foreground">
            <div>
                <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-[#20242b] mb-1 sm:text-[30px]">Profile</h1>
                <p className="text-sm text-muted-foreground">Your photo and account details. Only you can see them: LinkedLoom has no public profile page and doesn&apos;t publish these details.</p>
            </div>

            <Card className="bg-card border-border rounded-2xl shadow-sm">
                <CardContent className="p-6 flex items-center gap-6">
                    <div className="relative">
                        <div className="w-24 h-24 rounded-full bg-linear-to-br from-accent to-background border border-border flex items-center justify-center text-2xl font-bold text-primary overflow-hidden shadow-inner">
                            {profile?.photoURL ? (
                                <img src={profile.photoURL} alt={profile.displayName || "Avatar"} loading="lazy" className="w-full h-full rounded-full object-cover" />
                            ) : (
                                initials
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsEditModalOpen(true)}
                            aria-label="Change profile photo"
                            className="absolute bottom-0 right-0 w-8 h-8 bg-background border border-border rounded-full flex items-center justify-center text-primary hover:bg-accent transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-xl font-display font-semibold text-foreground truncate">{profile?.displayName || 'User'}</h2>
                        <p className="text-muted-foreground text-sm mb-1 truncate">{profile?.jobTitle || 'No job title'} {profile?.company ? `at ${profile.company}` : ''}</p>
                        {profile?.bio && (
                            <p className="text-muted-foreground text-xs italic max-w-lg line-clamp-2">{profile.bio}</p>
                        )}
                        <Button type="button" variant="outline" size="sm" onClick={() => setIsEditModalOpen(true)} className="mt-3 h-8 rounded-lg px-3 text-xs">
                            <Camera className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />Change photo
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card className="bg-card border-border rounded-2xl shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between p-6 pb-4">
                    <CardTitle className="text-base font-semibold text-foreground">Profile details</CardTitle>
                    {!isEditing ? (
                        <Button 
                            size="sm" 
                            variant="outline"
                            onClick={() => setIsEditing(true)}
                            className="flex items-center gap-1.5 border-border hover:border-primary/45 transition-colors font-semibold"
                        >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit details
                        </Button>
                    ) : (
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={handleCancel}
                                disabled={loading}
                                className="border-border text-foreground hover:bg-accent font-semibold"
                            >
                                Cancel
                            </Button>
                            <Button 
                                size="sm" 
                                onClick={handleSave} 
                                disabled={loading}
                                className="bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-lg"
                            >
                                {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Check className="w-4 h-4 mr-2" />}
                                Save Changes
                            </Button>
                        </div>
                    )}
                </CardHeader>
                <CardContent className="p-6 pt-0 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="displayName" className="text-muted-foreground text-xs font-medium">Full Name</Label>
                            <Input 
                                id="displayName"
                                value={formData.displayName} 
                                onChange={handleChange}
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="jobTitle" className="text-muted-foreground text-xs font-medium">Job Title</Label>
                            <Input 
                                id="jobTitle"
                                value={formData.jobTitle} 
                                onChange={handleChange}
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="company" className="text-muted-foreground text-xs font-medium">Company</Label>
                            <Input 
                                id="company"
                                value={formData.company} 
                                onChange={handleChange}
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="location" className="text-muted-foreground text-xs font-medium">Location</Label>
                            <Input 
                                id="location"
                                value={formData.location} 
                                onChange={handleChange}
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="bio" className="text-muted-foreground text-xs font-medium">Bio</Label>
                        <Textarea
                            id="bio"
                            value={formData.bio}
                            onChange={handleChange}
                            disabled={!isEditing}
                            maxLength={300}
                            aria-describedby="bio-hint"
                            className="bg-background border-border focus:border-primary shadow-none resize-none h-24 text-foreground disabled:opacity-70 disabled:cursor-not-allowed"
                        />
                        <p id="bio-hint" className="text-[11px] text-muted-foreground font-medium">Only you can see this. Up to 300 characters ({formData.bio.length}/300).</p>
                    </div>
                </CardContent>
            </Card>

            <Card className="bg-card border-border rounded-2xl shadow-sm">
                <CardHeader className="p-6 pb-4">
                    <CardTitle className="text-base font-semibold text-foreground">Contact details</CardTitle>
                    <p className="text-xs text-muted-foreground">Only visible to you.</p>
                </CardHeader>
                <CardContent className="p-6 pt-0 space-y-4">
                     <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-muted-foreground text-xs font-medium">Email</Label>
                            {/* Changing it here wouldn't change the sign-in email, so it's read-only. */}
                            <Input
                                id="email"
                                value={formData.email}
                                type="email"
                                readOnly
                                disabled
                                aria-describedby="email-hint"
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed"
                            />
                            <p id="email-hint" className="text-[11px] text-muted-foreground">The email you sign in with. It can&apos;t be changed here.</p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="phone" className="text-muted-foreground text-xs font-medium">Phone</Label>
                            <Input 
                                id="phone"
                                value={formData.phone} 
                                onChange={handleChange}
                                type="tel" 
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="website" className="text-muted-foreground text-xs font-medium">Website</Label>
                        <div className="relative">
                            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input 
                                id="website"
                                value={formData.website} 
                                onChange={handleChange}
                                placeholder="https://example.com"
                                disabled={!isEditing}
                                className="bg-background border-border focus:border-primary shadow-none pl-9 text-foreground disabled:opacity-70 disabled:cursor-not-allowed" 
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="bg-destructive/5 border-destructive/20 rounded-2xl shadow-sm">
                <CardHeader className="p-6 pb-2">
                    <CardTitle className="text-base font-semibold text-destructive flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />Delete your account
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6 pt-2">
                     {/* Same process as the Privacy Policy: deletion is handled on request, not self-serve yet. */}
                     <p className="text-muted-foreground text-sm mb-4">Account deletion isn&apos;t self-serve yet. Send us a deletion request and we&apos;ll confirm from your sign-in email, then delete your account and its data as described in the Privacy Policy. Once it&apos;s done, it can&apos;t be undone.</p>
                     <div className="flex flex-wrap items-center gap-3">
                        <Button asChild variant="outline" size="sm" className="bg-transparent border-destructive/20 text-destructive hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30">
                            <Link href={`${Routes.SETTINGS_CONTACT}?topic=account-deletion`}>Request account deletion</Link>
                        </Button>
                        <span className="text-xs text-muted-foreground">or email <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Delete my LinkedLoom account")}`} className="underline underline-offset-2">{CONTACT_EMAIL}</a></span>
                     </div>
                </CardContent>
            </Card>

            <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
                <DialogContent className="sm:max-w-md bg-card border-border text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-foreground">Edit Profile Photo</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-4 py-4">
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            accept="image/*"
                            className="hidden"
                        />
                        <Button 
                            onClick={handleUploadClick}
                            disabled={uploading}
                            className="w-full bg-primary hover:bg-primary/95 text-primary-foreground font-semibold flex items-center justify-center gap-2 h-11 rounded-xl"
                        >
                            {uploading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Camera className="w-4 h-4" />
                            )}
                            Upload New Photo
                        </Button>
                        
                        {profile?.photoURL && (
                            <Button 
                                onClick={handleRemovePhoto}
                                disabled={uploading}
                                variant="outline"
                                className="w-full bg-transparent border-destructive/30 hover:border-destructive text-destructive hover:bg-destructive/5 font-semibold flex items-center justify-center gap-2 h-11 rounded-xl"
                            >
                                Remove Current Photo
                            </Button>
                        )}
                        
                        <Button 
                            onClick={() => setIsEditModalOpen(false)}
                            disabled={uploading}
                            variant="ghost"
                            className="w-full text-muted-foreground hover:text-foreground h-11 rounded-xl"
                        >
                            Cancel
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
