import Image from "next/image";
import { cn } from "@/lib/utils";
import { ProductVideo } from "./ProductVideo";

type Media =
  | { kind: "image"; src: string; width: number; height: number }
  | { kind: "video"; src: string; poster: string; width: number; height: number };

/**
 * Real product media (captured by functions/scripts/capture-landing-media.mjs from the local emulators with
 * example data), with a light and a dark version that follow the site theme. `narrow` centres a tall
 * screenshot (e.g. the draft drawer) on a quiet background instead of stretching it to full width.
 */
export function ProductShot({
  title,
  alt,
  light,
  dark,
  narrow,
  className,
}: {
  title: string;
  alt: string;
  light: Media;
  dark: Media;
  narrow?: boolean;
  className?: string;
}) {
  const render = (media: Media, themeClass: string) =>
    media.kind === "video" ? (
      <ProductVideo src={media.src} poster={media.poster} label={alt} className={themeClass} />
    ) : (
      <Image
        src={media.src}
        alt={alt}
        width={media.width}
        height={media.height}
        sizes={narrow ? "420px" : "(min-width: 1024px) 680px, 100vw"}
        className={cn("h-auto w-full", themeClass)}
      />
    );

  return (
    <figure
      className={cn(
        "overflow-hidden rounded-[18px] border border-border bg-card text-card-foreground shadow-[0_1px_2px_rgba(32,36,43,0.04),0_12px_32px_-12px_rgba(32,36,43,0.14)] dark:shadow-none",
        className
      )}
    >
      <div aria-hidden="true" className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="text-[13px] font-medium">{title}</span>
        <span className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
          Example data
        </span>
      </div>
      <div className={cn(narrow && "bg-muted px-6 pt-6")}>
        <div className={cn(narrow && "mx-auto max-w-[420px] overflow-hidden rounded-t-xl border border-b-0 border-border")}>
          {render(light, "dark:hidden")}
          {render(dark, "hidden dark:block")}
        </div>
      </div>
    </figure>
  );
}
