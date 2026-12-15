import { Routes } from "@/lib/routes";

/** One name per destination, used by the sidebar, mobile nav, breadcrumbs and page titles. */
export const NAV_LABELS = {
    overview: "Overview",
    create: "Content Studio",
    posts: "Posts",
    calendar: "Calendar",
    autopilot: "Autopilot",
    analytics: "Analytics",
    settings: "Settings",
    profile: "Profile",
    preferences: "Preferences",
    connections: "Connections",
    aiKeys: "AI keys",
    credits: "Credits & usage",
    billing: "Billing",
    contact: "Help & contact",
} as const;

/** Settings sections (each keeps its own URL, so old links still work). */
export const SETTINGS_SECTIONS = [
    { label: NAV_LABELS.profile, href: Routes.SETTINGS_PROFILE },
    { label: NAV_LABELS.preferences, href: Routes.SETTINGS_PREFERENCES },
    { label: NAV_LABELS.connections, href: Routes.SETTINGS_CONNECTIONS },
    { label: NAV_LABELS.aiKeys, href: Routes.SETTINGS_AI_KEYS },
    { label: NAV_LABELS.credits, href: Routes.SETTINGS_CREDITS },
    { label: NAV_LABELS.billing, href: Routes.SETTINGS_BILLING, note: "Not available yet" },
    { label: NAV_LABELS.contact, href: Routes.SETTINGS_CONTACT },
] as const;

/** Breadcrumb trail for a path: [section, page]. The most specific route wins. */
const CRUMBS: Array<[string, string, string]> = [
    [Routes.ADMIN_OPS, "Operations", ""],
    [Routes.SETTINGS_BILLING, NAV_LABELS.settings, NAV_LABELS.billing],
    [Routes.SETTINGS_CONTACT, NAV_LABELS.settings, NAV_LABELS.contact],
    [Routes.SETTINGS_PREFERENCES, NAV_LABELS.settings, NAV_LABELS.preferences],
    [Routes.SETTINGS_CONNECTIONS, NAV_LABELS.settings, NAV_LABELS.connections],
    [Routes.SETTINGS_AI_KEYS, NAV_LABELS.settings, NAV_LABELS.aiKeys],
    [Routes.SETTINGS_CREDITS, NAV_LABELS.settings, NAV_LABELS.credits],
    [Routes.SETTINGS_PROFILE, NAV_LABELS.settings, NAV_LABELS.profile],
    [Routes.AUTOPILOT_NEW, NAV_LABELS.autopilot, "New persona"],
    [Routes.AUTOPILOT_STUDIO, NAV_LABELS.autopilot, "Writing voices"],
    [Routes.AUTOPILOT, NAV_LABELS.autopilot, ""],
    [Routes.CREATE_POST, NAV_LABELS.create, ""],
    [Routes.SCHEDULE, NAV_LABELS.posts, ""],
    [Routes.CALENDAR, NAV_LABELS.calendar, ""],
    [Routes.ANALYTICS, NAV_LABELS.analytics, ""],
    [Routes.DASHBOARD, NAV_LABELS.overview, ""],
];

export function breadcrumbFor(pathname: string): { section: string; page?: string; sectionHref?: string } {
    const match = CRUMBS.find(([route]) => pathname === route || (route !== Routes.DASHBOARD && pathname.startsWith(`${route}/`)));
    if (!match) return { section: "Workspace" };
    const [route, section, page] = match;
    const sectionHref = section === NAV_LABELS.settings ? Routes.SETTINGS_PROFILE : section === NAV_LABELS.autopilot ? Routes.AUTOPILOT : route;
    return page ? { section, page, sectionHref } : { section };
}
