import Link from "next/link";
import { Wordmark } from "@/components/landing/Wordmark";

/**
 * Full-page message for errors and "not found" outside the app shell. Renders its own <main id="main">
 * so the skip link works. Actions are passed in (the error boundary adds "Try again").
 */
export function ErrorScreen({
  code,
  title,
  description,
  children,
}: {
  code?: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="brand-surface flex min-h-dvh flex-col bg-background px-4 py-5 text-foreground sm:px-8">
      <header>
        <Link href="/" aria-label="LinkedLoom home" className="inline-flex min-h-11 items-center rounded-lg">
          <Wordmark />
        </Link>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 items-center justify-center py-10 outline-none">
        <div className="w-full max-w-[460px]">
          {code && <p className="font-mono text-[13px] text-muted-foreground">{code}</p>}
          <h1 className="mt-2 text-[28px] font-semibold leading-tight">{title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{description}</p>
          <div className="mt-8 flex flex-wrap gap-3">{children}</div>
        </div>
      </main>
    </div>
  );
}
