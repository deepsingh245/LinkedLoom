"use client";

import { useEffect, useRef } from "react";
import { LinkedinIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A form-level message (server error or confirmation). Announced by screen readers and focused when it appears,
 * so keyboard users land on it after submitting. Errors use role="alert"; confirmations use role="status".
 */
export function FormAlert({ message, tone = "error" }: { message: string; tone?: "error" | "success" }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <p
      ref={ref}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring"
          : "rounded-lg border border-border bg-teal-wash px-3 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      }
    >
      {message}
    </p>
  );
}

export function AuthHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-[28px] font-semibold leading-tight">{title}</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">{description}</p>
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-[13px] text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or continue with
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function SocialButtons({
  onGoogle,
  onLinkedIn,
  disabled,
}: {
  onGoogle: () => void;
  onLinkedIn: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button type="button" variant="outline" className="h-11" onClick={onGoogle} disabled={disabled}>
        <GoogleIcon />
        Google
      </Button>
      <Button type="button" variant="outline" className="h-11" onClick={onLinkedIn} disabled={disabled}>
        <LinkedinIcon className="text-[#0a66c2] dark:text-[#70b5f9]" />
        LinkedIn
      </Button>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}
