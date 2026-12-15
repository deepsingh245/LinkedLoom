import { cn } from "@/lib/utils";

const LEFT_L_PATH =
  "M 133 114 H 171 A 11 11 0 0 1 182 125 V 261 A 14 14 0 0 0 196 275 H 281 A 11 11 0 0 1 292 286 V 324 A 11 11 0 0 1 281 335 H 168 A 46 46 0 0 1 122 289 V 125 A 11 11 0 0 1 133 114 Z";

type LoaderSize = "xs" | "sm" | "md" | "lg";

const SIZE_MAP: Record<LoaderSize, number> = {
  xs: 16,
  sm: 20,
  md: 32,
  lg: 48,
};

export interface LinkedLoomLoaderProps {
  size?: LoaderSize | number;
  label?: string;
  showLabel?: boolean;
  paused?: boolean;
  className?: string;
}

export function LinkedLoomLoader({
  size = "md",
  label = "Loading…",
  showLabel = false,
  paused = false,
  className,
}: LinkedLoomLoaderProps) {
  const px = typeof size === "number" ? size : SIZE_MAP[size];

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      {/* overflow-visible: the two L shapes slide apart while spinning and would otherwise clip at the edge. */}
      <svg
        width={px}
        height={px}
        viewBox="56 56 400 400"
        fill="none"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        {/* The mark's centre (256,256) becomes the origin, so the spin pivots on the middle of the logo. */}
        <g transform="translate(256 256)">
          <g className={paused ? undefined : "ll-pivot-spin"}>
            <g className={paused ? undefined : "ll-pivot-apart-a"}>
              <path d={LEFT_L_PATH} transform="translate(-256 -256)" className="fill-[#20242B] dark:fill-[#EDEDEE]" />
            </g>
            <g className={paused ? undefined : "ll-pivot-apart-b"}>
              <path d={LEFT_L_PATH} transform="rotate(180) translate(-256 -256)" fill="#357D72" />
            </g>
          </g>
        </g>
      </svg>
      {showLabel ? (
        <span className="text-sm text-muted-foreground">{label}</span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </span>
  );
}
