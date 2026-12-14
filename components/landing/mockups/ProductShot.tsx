import Image from "next/image";
import { cn } from "@/lib/utils";
import { ProductVideo } from "./ProductVideo";

type Media =
  | { kind: "image"; src: string; width: number; height: number }
  | { kind: "video"; src: string; poster: string; width: number; height: number };

/**
 * Real product media (light and dark versions that follow the site theme), rendered directly without a wrapper chrome.
 */
export function ProductShot({
  alt,
  light,
  dark,
  className,
}: {
  title?: string;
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
        sizes="(min-width: 1024px) 680px, 100vw"
        className={cn("h-auto w-full", themeClass)}
      />
    );

  return (
    <figure className={cn("overflow-hidden rounded-xl", className)}>
      {render(light, "dark:hidden")}
      {render(dark, "hidden dark:block")}
    </figure>
  );
}
