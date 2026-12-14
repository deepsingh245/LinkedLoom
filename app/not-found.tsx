import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ErrorScreen } from "@/components/errors/ErrorScreen";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      title="We couldn't find that page."
      description="The link may be old or mistyped. Your posts and drafts are safe."
    >
      <Button asChild className="h-11 px-5">
        <Link href="/dashboard">Go to dashboard</Link>
      </Button>
      <Button asChild variant="outline" className="h-11 px-5">
        <Link href="/">Home page</Link>
      </Button>
    </ErrorScreen>
  );
}
