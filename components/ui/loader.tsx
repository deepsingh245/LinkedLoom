import { cn } from "@/lib/utils";
import { LinkedLoomLoader } from "@/components/shared/LinkedLoomLoader";

interface LoaderProps extends React.HTMLAttributes<HTMLDivElement> {
    size?: "sm" | "default" | "lg" | "xl";
}

export function Loader({ className, size = "default", ...props }: LoaderProps) {
    const sizes = {
        sm: 16,
        default: 32,
        lg: 48,
        xl: 64,
    };

    return (
        <div className={cn("flex justify-center items-center", className)} {...props}>
            <LinkedLoomLoader size={sizes[size]} label={props["aria-label"] ?? "Loading…"} />
        </div>
    );
}

export function PageLoader() {
    return (
        <div className="flex h-[50vh] w-full items-center justify-center">
            <Loader size="lg" />
        </div>
    )
}
