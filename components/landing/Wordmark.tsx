import Image from "next/image";
import { cn } from "@/lib/utils";

/** Box-free LL mark and name, matched to the current theme. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-[-0.035em] text-foreground", className)}>
      <Image src="/brand-kit/01-icons/mark-only/linkedloom-mark-light-bg.svg" alt="" width={48} height={48} className="size-12 shrink-0 dark:hidden" />
      <Image src="/brand-kit/01-icons/mark-only/linkedloom-mark-dark-bg.svg" alt="" width={48} height={48} className="hidden size-12 shrink-0 dark:block" />
      <span className="text-[20px]">LinkedLoom</span>
    </span>
  );
}
