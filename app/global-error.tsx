"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort boundary: replaces the root layout when it fails, so it brings its own <html>/<body>
 * and uses no providers (theme, query, toaster) that may be what broke.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("App error", error.digest ?? error.message);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>Something went wrong | LinkedLoom</title>
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        <main id="main" tabIndex={-1} className="flex min-h-dvh items-center justify-center px-4 outline-none">
          <div className="w-full max-w-[460px]">
            {error.digest && <p className="font-mono text-[13px] text-muted-foreground">Error {error.digest}</p>}
            <h1 className="mt-2 text-[28px] font-semibold leading-tight">LinkedLoom hit a problem.</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Reload to try again. Your posts and drafts are saved on our servers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Try again
              </button>
              {/* A full page load on purpose: the root layout failed, so client-side navigation can't be trusted. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/"
                className="inline-flex h-11 items-center rounded-lg border border-border px-5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Home page
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
