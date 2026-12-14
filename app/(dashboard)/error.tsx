"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Routes } from "@/lib/routes";

/** Error boundary inside the app shell: the sidebar and header stay, only the page area shows this. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page error", error.digest ?? error.message);
    document.title = "Something went wrong | LinkedLoom";
  }, [error]);

  return (
    <div className="mx-auto max-w-xl py-16">
      {error.digest && <p className="font-mono text-[13px] text-muted-foreground">Error {error.digest}</p>}
      <h1 className="mt-2 text-2xl font-semibold leading-tight">This page hit a problem.</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
        Try again. Your posts, drafts and schedule are saved on our servers. If it keeps happening, let us know what you were doing.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button className="h-11 px-5" onClick={reset}>Try again</Button>
        <Button asChild variant="outline" className="h-11 px-5">
          <Link href={Routes.DASHBOARD}>Go to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
