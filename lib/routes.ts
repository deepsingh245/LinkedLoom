export const Routes = {
    HOME: "/",
    LOGIN: "/login",
    REGISTER: "/register",
    FORGOT_PASSWORD: "/forgot-password",
    DASHBOARD: "/dashboard",
    CREATE_POST: "/create",
    SCHEDULE: "/schedule",
    CALENDAR: "/calendar",
    ANALYTICS: "/analytics",
    AUTOPILOT: "/autopilot",
    AUTOPILOT_STUDIO: "/autopilot/studio",
    AUTOPILOT_NEW: "/autopilot/new",
    // Approval inbox and research runs are sections of the single Autopilot page.
    AUTOPILOT_DRAFTS: "/autopilot#approval",
    AUTOPILOT_RUNS: "/autopilot#research",
    SETTINGS_PROFILE: "/settings/profile",
    SETTINGS_PREFERENCES: "/settings/preferences",
    SETTINGS_CONNECTIONS: "/settings/connections",
    SETTINGS_AI_KEYS: "/settings/ai-keys",
    SETTINGS_CREDITS: "/settings/credits",
    SETTINGS_BILLING: "/settings/billing",
    SETTINGS_CONTACT: "/settings/contact",
    CONTACT: "/contact",
    SETTINGS: "/settings/profile",
    ADMIN_OPS: "/admin/ops",
} as const;

export const autopilotPersonaRoute = (personaId: string): string =>
    `${Routes.AUTOPILOT}/${encodeURIComponent(personaId)}`;
