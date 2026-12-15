"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Sidebar } from "./Sidebar";
import { SkipLink } from "./SkipLink";
import { RouteFocus } from "./RouteFocus";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Routes } from "@/lib/routes";
import { Bot, CalendarDays, FileText, LayoutDashboard, Menu, MessageSquare, Moon, PenTool, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/components/providers/auth-provider";
import { updateUserProfile } from "@/lib/firebase/user";
import type { UserPreferences } from "@/types";
import { applyDisplayPreferences, mergePreferences } from "@/lib/preferences";
import { NAV_LABELS, SETTINGS_SECTIONS, breadcrumbFor } from "@/lib/navigation";
import { StarterHelper } from "@/components/features/starter-helper/StarterHelper";
import { ASK_LINKEDLOOM_LAUNCHER_ID, ASK_LINKEDLOOM_OPEN_EVENT, AskLinkedLoomPanel } from "@/components/features/ask-linkedloom/AskLinkedLoomPanel";

const AUTOPILOT_ENABLED = process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED === "true";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const [askOpen, setAskOpen] = useState(false);
    const pathname = usePathname();
    const { resolvedTheme, setTheme } = useTheme();
    const { user, profile } = useAuth();
    const isSettings = pathname.startsWith("/settings");
    const crumb = breadcrumbFor(pathname);

    useEffect(() => {
        const handleOpenAsk = () => setAskOpen(true);
        window.addEventListener(ASK_LINKEDLOOM_OPEN_EVENT, handleOpenAsk);
        return () => window.removeEventListener(ASK_LINKEDLOOM_OPEN_EVENT, handleOpenAsk);
    }, []);

    // Close the mobile menu after navigating (adjusting state during render instead of in an effect).
    const [lastPath, setLastPath] = useState(pathname);
    if (pathname !== lastPath) {
        setLastPath(pathname);
        setOpen(false);
    }
    // Apply the saved theme only when the saved value itself changes (first load, or another device). Re-applying it on
    // every render would undo a toggle for a moment, until the new choice finishes saving: the page flickered back and forth.
    const lastSavedTheme = useRef<string | undefined>(undefined);
    useEffect(() => {
        const savedTheme = profile?.preferences?.theme;
        if (!savedTheme || savedTheme === lastSavedTheme.current) return;
        lastSavedTheme.current = savedTheme;
        setTheme(savedTheme);
    }, [profile?.preferences?.theme, setTheme]);
    useEffect(() => {
        applyDisplayPreferences(mergePreferences(profile?.preferences));
    }, [profile?.preferences]);

    const toggleTheme = () => {
        const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
        setTheme(nextTheme);
        if (profile?.uid) {
            const preferences: UserPreferences = { ...mergePreferences(profile.preferences), theme: nextTheme };
            void updateUserProfile(profile.uid, { preferences }).catch((error) => {
                console.error("Failed to save theme preference:", error);
            });
        }
    };

    return (
        <div className="dashboard-theme fixed inset-0 flex h-dvh overflow-hidden bg-background font-sans antialiased text-foreground">
            <SkipLink />
            <RouteFocus />
            <StarterHelper />
            <AskLinkedLoomPanel open={askOpen} onOpenChange={setAskOpen} workspaceId={user?.uid} />
            <Sidebar className="hidden lg:flex" />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <header className="z-20 flex h-[58px] shrink-0 items-center justify-between border-b border-border bg-card/95 px-3 backdrop-blur md:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <Sheet open={open} onOpenChange={setOpen}>
                            <SheetTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-lg text-muted-foreground hover:bg-accent lg:hidden" aria-label="Open navigation">
                                    <Menu className="h-[18px] w-[18px]" />
                                </Button>
                            </SheetTrigger>
                            <SheetContent side="left" className="w-[260px] border-border bg-card p-0">
                                <SheetTitle className="sr-only">Navigation</SheetTitle>
                                <Sidebar className="w-full border-r-0" />
                            </SheetContent>
                        </Sheet>

                        <Link href={Routes.DASHBOARD} aria-label="LinkedLoom, go to Overview" className="flex size-10 shrink-0 items-center justify-center rounded-lg sm:hidden"><Image src="/brand-kit/01-icons/mark-only/linkedloom-mark-light-bg.svg" alt="" width={40} height={40} className="size-10 dark:hidden" /><Image src="/brand-kit/01-icons/mark-only/linkedloom-mark-dark-bg.svg" alt="" width={40} height={40} className="hidden size-10 dark:block" /></Link>
                        <nav aria-label="Breadcrumb" className="min-w-0 text-xs">
                            <ol className="flex min-w-0 items-center gap-2">
                                {crumb.page ? (
                                    <>
                                        <li className="hidden sm:block"><Link href={crumb.sectionHref ?? Routes.DASHBOARD} className="text-muted-foreground hover:text-foreground hover:underline">{crumb.section}</Link></li>
                                        <li className="hidden text-muted-foreground sm:block" aria-hidden="true">/</li>
                                        <li className="truncate font-semibold text-foreground" aria-current="page">{crumb.page}</li>
                                    </>
                                ) : (
                                    <li className="truncate font-semibold text-foreground" aria-current="page">{crumb.section}</li>
                                )}
                            </ol>
                        </nav>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`} className="h-9 w-9 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">
                            {resolvedTheme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
                        </Button>
                        <span className="hidden h-6 w-px bg-border sm:block" />
                        <LogoutButton />
                    </div>
                </header>

                {/* tabIndex -1: the skip link and route changes can move focus here without adding a tab stop. */}
                <main id="main" tabIndex={-1} className={cn("min-h-0 flex-1 overflow-y-auto px-3 pb-24 pt-4 outline-none md:px-6 md:pt-6 lg:pb-6", isSettings && "px-4 py-6 md:px-8 md:py-8")}>
                    {isSettings ? (
                        <div className="mx-auto w-full max-w-4xl space-y-6">
                            <SettingsNavigation />
                            {children}
                        </div>
                    ) : children}
                </main>

                <MobileNavigation />
            </div>
            {!askOpen && (
                <Button
                    type="button"
                    id={ASK_LINKEDLOOM_LAUNCHER_ID}
                    onClick={() => setAskOpen(true)}
                    aria-label="Ask LinkedLoom"
                    className="fixed bottom-20 right-4 z-40 h-11 gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-lg transition-transform hover:bg-primary/90 active:translate-y-px lg:bottom-6 lg:right-6"
                >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Ask LinkedLoom</span>
                </Button>
            )}
        </div>
    );
}

/** Profile, Preferences, Connections and Billing are one Settings area; each keeps its own URL. */
function SettingsNavigation() {
    const pathname = usePathname();
    return (
        <nav aria-label="Settings sections" className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
            {SETTINGS_SECTIONS.map((section) => {
                const active = pathname === section.href || pathname.startsWith(`${section.href}/`);
                return (
                    <Link
                        key={section.href}
                        href={section.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                            "flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                    >
                        {section.label}
                        {"note" in section && <span className={cn("rounded-full px-1.5 text-[10px] font-medium", active ? "bg-primary-foreground text-[#1f4f47]" : "bg-muted text-foreground")}>{section.note}</span>}
                    </Link>
                );
            })}
        </nav>
    );
}

function MobileNavigation() {
    const pathname = usePathname();
    // Daily destinations; Analytics and Settings stay one tap away in the menu.
    const items = [
        { label: NAV_LABELS.overview, href: Routes.DASHBOARD, icon: LayoutDashboard },
        { label: "Create", href: Routes.CREATE_POST, icon: PenTool },
        { label: NAV_LABELS.posts, href: Routes.SCHEDULE, icon: FileText },
        { label: NAV_LABELS.calendar, href: Routes.CALENDAR, icon: CalendarDays },
        ...(AUTOPILOT_ENABLED ? [{ label: NAV_LABELS.autopilot, href: Routes.AUTOPILOT, icon: Bot }] : []),
    ];

    return (
        <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-card/95 px-1 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1.5 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map(({ label, href, icon: Icon }) => {
                const active = pathname === href || (href !== Routes.DASHBOARD && pathname.startsWith(`${href}/`));
                return (
                    <Link key={href} href={href} data-starter-target={href === Routes.SCHEDULE ? "posts" : href === Routes.CALENDAR ? "calendar" : href === Routes.AUTOPILOT ? "autopilot" : undefined} aria-current={active ? "page" : undefined} className={cn("flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active ? "text-primary" : "text-muted-foreground hover:text-primary")}>
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                        <span>{label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
