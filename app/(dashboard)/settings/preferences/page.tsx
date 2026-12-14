"use client";

import { useId } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { updateUserProfile } from "@/lib/firebase/user";
import { successToast, dangerToast } from "@/lib/toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserPreferences } from "@/types";
import { useTheme } from "next-themes";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { mergePreferences } from "@/lib/preferences";

/** On/off switch (role="switch"), named by its visible label and described by the helper text. */
function CustomSwitch({
  checked,
  onCheckedChange,
  disabled = false,
  labelledBy,
  describedBy,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  labelledBy: string;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => !disabled && onCheckedChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${checked ? "bg-primary" : "bg-muted ring-1 ring-inset ring-border"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      disabled={disabled}
    >
      <span
        aria-hidden="true"
        className={`absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-transform duration-200 ${checked ? "translate-x-5 bg-background" : "bg-muted-foreground"}`}
      ></span>
    </button>
  );
}

function ComingSoon() {
  return (
    <span className="ml-2 rounded-full border border-border bg-secondary px-2 py-0.5 align-middle text-[11px] font-medium text-foreground">
      Coming soon
    </span>
  );
}

/** A labelled switch row. Not-yet-available rows keep full-contrast text; only the switch is disabled. */
function SettingsRow({ title, description, checked, onCheckedChange, disabled }: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="space-y-0.5">
        <p id={`${id}-label`} className="text-sm font-medium text-foreground">{title}</p>
        <p id={`${id}-desc`} className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <CustomSwitch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} labelledBy={`${id}-label`} describedBy={`${id}-desc`} />
    </div>
  );
}

/** A labelled select (the visible label names the combobox). */
function SelectField({ label, value, onValueChange, options, disabled, badge }: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  badge?: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-[13px] text-muted-foreground">{label}{badge}</Label>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} className="h-10 w-full rounded-lg border-border bg-background text-foreground shadow-none focus:ring-primary">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="border-border bg-card text-foreground">
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

type PreferenceKey = keyof UserPreferences | `notifications.${keyof UserPreferences['notifications']}` | `ai.${keyof UserPreferences['ai']}` | `privacy.${keyof UserPreferences['privacy']}`;
type PreferenceValue = UserPreferences[keyof UserPreferences] | UserPreferences['notifications'][keyof UserPreferences['notifications']] | UserPreferences['ai'][keyof UserPreferences['ai']] | UserPreferences['privacy'][keyof UserPreferences['privacy']];

/**
 * Sets a value on a nested object path.
 */
function set(obj: Partial<UserPreferences>, path: string, value: PreferenceValue): Partial<UserPreferences> {
    const keys = path.split('.');
    let current: Record<string, unknown> = obj;
    for (let i = 0; i < keys.length - 1; i++) {
        const key = keys[i];
        if (current[key] === undefined || typeof current[key] !== 'object' || current[key] === null) {
            current[key] = {};
        }
        current = current[key] as Record<string, unknown>;
    }
    current[keys[keys.length - 1]] = value;
    return obj;
}

export default function SettingsPage() {
  const { user, profile, loading } = useAuth();
  const { setTheme } = useTheme();

  const handleUpdate = async (
    key: PreferenceKey,
    value: PreferenceValue
  ) => {
    if (!user?.uid) return;

    try {
      // Deep copy to avoid state mutation issues
      const updatedPrefs: Partial<UserPreferences> = JSON.parse(
        JSON.stringify(mergePreferences(profile?.preferences))
      );

      set(updatedPrefs, key, value);

      // If the theme is being updated, also update it in the app
      if (key === "theme") {
        setTheme(value as string);
      }

      await updateUserProfile(user.uid, {
        preferences: updatedPrefs as UserPreferences,
      });
      successToast("Preferences updated.");
    } catch (error) {
      console.error("Failed to update preferences:", error);
      dangerToast("Failed to save changes.");
    }
  };

  if (loading) {
    return <div className="p-8 text-muted-foreground" role="status">Loading preferences…</div>;
  }

  const prefs: UserPreferences = mergePreferences(profile?.preferences);

  return (
    <div className="space-y-8 pb-20">
      <div>
        <h1 className="mb-1 text-[26px] font-semibold tracking-[-0.04em] text-foreground sm:text-[30px]">
          Preferences
        </h1>
        <p className="text-sm text-muted-foreground">
          Customize your experience and preferences. Changes save as soon as you make them.
        </p>
      </div>

      {/* Appearance */}
      <Card className="rounded-2xl border-border bg-card">
        <CardHeader className="p-6 pb-2">
          <CardTitle className="text-base font-semibold text-foreground">
            <h2>Appearance</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-6 pt-2">
          <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-[13px] text-muted-foreground">Theme</Label>
              <div className="flex h-10 items-center justify-between gap-3 rounded-lg border border-border bg-background px-3">
                <span className="text-sm text-foreground">
                  {prefs.theme === "system" ? "System default" : prefs.theme === "dark" ? "Dark" : "Light"}
                </span>
                <ModeToggle onThemeChange={(theme) => void handleUpdate("theme", theme)} />
              </div>
            </div>
            <SelectField
              label="Density"
              badge={<ComingSoon />}
              disabled
              value={prefs.density || "comfortable"}
              onValueChange={(val) => handleUpdate("density", val as UserPreferences["density"])}
              options={[{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }]}
            />
          </div>

          <div className="pt-2">
            <SettingsRow
              title="Animations & Transitions"
              description="Turn off for a reduced-motion experience"
              checked={prefs.animationsEnabled !== false}
              onCheckedChange={(val) => handleUpdate("animationsEnabled", val)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card className="rounded-2xl border-border bg-card">
        <CardHeader className="p-6 pb-2">
          <CardTitle className="text-base font-semibold text-foreground">
            <h2>Notifications <ComingSoon /></h2>
          </CardTitle>
          <p className="text-[13px] text-muted-foreground">Email notifications aren&apos;t available yet, so these switches can&apos;t be changed.</p>
        </CardHeader>
        <CardContent className="p-6 pt-0">
          <SettingsRow title="Post Published" description="When your scheduled posts go live" checked={!!prefs.notifications?.postPublished} onCheckedChange={(val) => handleUpdate("notifications.postPublished", val)} disabled />
          <SettingsRow title="Weekly Digest" description="Performance summary every Monday" checked={!!prefs.notifications?.weeklyDigest} onCheckedChange={(val) => handleUpdate("notifications.weeklyDigest", val)} disabled />
          <SettingsRow title="AI Suggestions" description="New post ideas based on your best content" checked={!!prefs.notifications?.aiSuggestions} onCheckedChange={(val) => handleUpdate("notifications.aiSuggestions", val)} disabled />
          <SettingsRow title="Comment Alerts" description="Notify when posts receive comments" checked={!!prefs.notifications?.commentAlerts} onCheckedChange={(val) => handleUpdate("notifications.commentAlerts", val)} disabled />
          <SettingsRow title="Milestone Alerts" description="When you hit follower or view milestones" checked={!!prefs.notifications?.milestoneAlerts} onCheckedChange={(val) => handleUpdate("notifications.milestoneAlerts", val)} disabled />
          <SettingsRow title="Product Updates" description="LinkedLoom new features and announcements" checked={!!prefs.notifications?.productUpdates} onCheckedChange={(val) => handleUpdate("notifications.productUpdates", val)} disabled />
        </CardContent>
      </Card>

      {/* AI Preferences */}
      <Card className="rounded-2xl border-border bg-card">
        <CardHeader className="p-6 pb-2">
          <CardTitle className="text-base font-semibold text-foreground">
            <h2>AI Preferences</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-6 pt-2">
          <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2">
            <SelectField
              label="Default Tone (Content Studio)"
              value={prefs.ai?.defaultTone || "professional"}
              onValueChange={(val) => handleUpdate("ai.defaultTone", val)}
              options={[{ value: "professional", label: "Professional" }, { value: "casual", label: "Casual" }, { value: "viral", label: "Viral" }, { value: "storytelling", label: "Storytelling" }]}
            />
            <SelectField
              label="Content Language (Content Studio)"
              value={prefs.ai?.language || "english"}
              onValueChange={(val) => handleUpdate("ai.language", val)}
              options={[{ value: "english", label: "English" }, { value: "spanish", label: "Spanish" }, { value: "french", label: "French" }, { value: "german", label: "German" }]}
            />
          </div>

          <div className="pt-2">
            <SettingsRow
              title="Auto-add Hashtags"
              description="Let Content Studio's AI end posts with relevant hashtags"
              checked={!!prefs.ai?.autoHashtags}
              onCheckedChange={(val) => handleUpdate("ai.autoHashtags", val)}
            />
            <SettingsRow
              title="Smart Suggestions (coming soon)"
              description="Show AI-powered topic ideas in your dashboard"
              checked={!!prefs.ai?.smartSuggestions}
              onCheckedChange={(val) => handleUpdate("ai.smartSuggestions", val)}
              disabled
            />
          </div>
        </CardContent>
      </Card>

      {/* Privacy & Security */}
      <Card className="rounded-2xl border-border bg-card">
        <CardHeader className="p-6 pb-2">
          <CardTitle className="text-base font-semibold text-foreground">
            <h2>Privacy & Security <ComingSoon /></h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-6 pt-0">
          <SettingsRow
            title="Two-Factor Authentication"
            description="Add an extra layer of security. Not available yet."
            checked={!!prefs.privacy?.twoFactorAuth}
            onCheckedChange={(val) => handleUpdate("privacy.twoFactorAuth", val)}
            disabled
          />
        </CardContent>
      </Card>
    </div>
  );
}
