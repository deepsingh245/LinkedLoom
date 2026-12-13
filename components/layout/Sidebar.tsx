import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    BarChart3,
    Bot,
    CalendarDays,
    FileText,
    LayoutDashboard,
    LifeBuoy,
    PenTool,
    Settings,
} from "lucide-react";
import { Routes } from "@/lib/routes";
import { NAV_LABELS } from "@/lib/navigation";

const AUTOPILOT_ENABLED = process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED === "true";

type SidebarProps = React.HTMLAttributes<HTMLDivElement>;

// Daily publishing destinations first. Names match page titles and breadcrumbs (lib/navigation.ts).
const primaryItems = [
    { label: NAV_LABELS.overview, href: Routes.DASHBOARD, icon: LayoutDashboard },
    { label: NAV_LABELS.create, href: Routes.CREATE_POST, icon: PenTool },
    { label: NAV_LABELS.posts, href: Routes.SCHEDULE, icon: FileText },
    { label: NAV_LABELS.calendar, href: Routes.CALENDAR, icon: CalendarDays },
    ...(AUTOPILOT_ENABLED ? [{ label: NAV_LABELS.autopilot, href: Routes.AUTOPILOT, icon: Bot }] : []),
    { label: NAV_LABELS.analytics, href: Routes.ANALYTICS, icon: BarChart3 },
];

export function Sidebar({ className }: SidebarProps) {
    const pathname = usePathname();
    const { profile } = useAuth();
    const initials = profile?.displayName
        ? profile.displayName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
        : profile?.email?.slice(0, 2).toUpperCase() || "?";

    return (
        <aside className={cn(
            "flex h-full w-[240px] shrink-0 flex-col border-r border-border bg-card px-3 py-4 text-foreground",
            className,
        )}>
            {/* Name comes from the visible text ("LinkedLoom") plus a hidden hint, so voice and agent users can say/see the same word. */}
            <Link href={Routes.DASHBOARD} className="mb-5 flex items-center gap-2.5 rounded-lg px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-base font-bold text-primary-foreground" aria-hidden="true">L</span>
                <span className="font-semibold tracking-[-0.03em]">LinkedLoom<span className="sr-only">, go to Overview</span></span>
            </Link>

            <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto">
                {primaryItems.map((item) => (
                    <NavItem key={item.href} href={item.href} starterTarget={item.href === Routes.SCHEDULE ? "posts" : item.href === Routes.CALENDAR ? "calendar" : item.href === Routes.AUTOPILOT ? "autopilot" : undefined} active={isActive(pathname, item.href)} icon={<item.icon className="h-4 w-4" />}>
                        {item.label}
                    </NavItem>
                ))}
                <div className="my-3 border-t border-border" role="presentation" />
                <NavItem href={Routes.SETTINGS_PROFILE} active={pathname.startsWith("/settings")} icon={<Settings className="h-4 w-4" />}>
                    {NAV_LABELS.settings}
                </NavItem>
            </nav>

            <div className="mt-3 border-t border-border pt-3">
                <Link
                    href={Routes.SETTINGS_CONTACT}
                    aria-current={pathname === Routes.SETTINGS_CONTACT ? "page" : undefined}
                    className="mb-1 flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <LifeBuoy className="h-4 w-4" aria-hidden="true" />{NAV_LABELS.contact}
                </Link>
                <Link href={Routes.SETTINGS_PROFILE} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Avatar className="h-7 w-7 border border-border">
                        <AvatarImage src={profile?.photoURL || ""} alt="" className="object-cover" />
                        <AvatarFallback className="bg-primary/10 text-[10px] font-semibold text-foreground">{initials}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold">{profile?.displayName || "Your profile"}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{profile?.email || "Profile settings"}</span>
                    </span>
                </Link>
            </div>
        </aside>
    );
}

function isActive(pathname: string, href: string) {
    return pathname === href || (href !== Routes.DASHBOARD && pathname.startsWith(`${href}/`));
}

function NavItem({ href, icon, children, active, starterTarget }: { href: string; icon: React.ReactNode; children: React.ReactNode; active?: boolean; starterTarget?: string }) {
    return (
        <Link
            href={href}
            data-starter-target={starterTarget}
            aria-current={active ? "page" : undefined}
            className={cn(
                "group relative flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-accent font-semibold text-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
        >
            <span className={cn("transition-colors", active ? "text-primary" : "text-muted-foreground group-hover:text-primary")}>{icon}</span>
            <span className="flex-1">{children}</span>
        </Link>
    );
}
