"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ErrorScreen } from "@/components/errors/ErrorScreen";

/** Error boundary for pages outside the app shell (home, legal, auth). The root layout and theme stay. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // The digest matches the server log entry; no message details are shown to the user.
    console.error("Page error", error.digest ?? error.message);
    document.title = "Something went wrong | LinkedLoom";
  }, [error]);

  return (
    <ErrorScreen
      code={error.digest ? `Error ${error.digest}` : undefined}
      title="Something went wrong."
      description="This page hit a problem. Try again, and if it keeps happening, let us know what you were doing."
    >
      <Button className="h-11 px-5" onClick={reset}>Try again</Button>
      <Button asChild variant="outline" className="h-11 px-5">
        <Link href="/">Home page</Link>
      </Button>
    </ErrorScreen>
  );
}
