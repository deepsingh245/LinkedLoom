import { describe, expect, it } from "vitest";
import { decide, safeNext } from "./route-guard";

describe("edge route guard", () => {
    it("sends signed-out visitors of app pages to login, remembering where they were going", () => {
        expect(decide("/dashboard", "", false)).toEqual({ action: "redirect", to: "/login?next=%2Fdashboard" });
        expect(decide("/autopilot/new", "?x=1", false)).toEqual({ action: "redirect", to: "/login?next=%2Fautopilot%2Fnew%3Fx%3D1" });
        expect(decide("/admin/ops", "", false).action).toBe("redirect");
    });

    it("leaves public pages alone", () => {
        for (const path of ["/", "/login", "/register", "/forgot-password", "/privacy", "/terms", "/contact", "/linkedin/callback", "/dashboardx"]) {
            expect(decide(path, "", false)).toEqual({ action: "next" });
        }
        expect(decide("/", "", true)).toEqual({ action: "next" });
        expect(decide("/dashboard", "", true)).toEqual({ action: "next" });
    });

    it("sends signed-in users away from login/register to the dashboard or a safe next page", () => {
        expect(decide("/login", "", true)).toEqual({ action: "redirect", to: "/dashboard" });
        expect(decide("/register", "", true)).toEqual({ action: "redirect", to: "/dashboard" });
        expect(decide("/login", "?next=%2Fcalendar", true)).toEqual({ action: "redirect", to: "/calendar" });
        expect(decide("/login", "?next=https%3A%2F%2Fevil.com", true)).toEqual({ action: "redirect", to: "/dashboard" });
    });

    it("only accepts same-site relative next paths", () => {
        expect(safeNext("/schedule?tab=drafts")).toBe("/schedule?tab=drafts");
        expect(safeNext("https://evil.com")).toBeNull();
        expect(safeNext("//evil.com")).toBeNull();
        expect(safeNext("/\\evil.com")).toBeNull();
        expect(safeNext("/login")).toBeNull();
        expect(safeNext(null)).toBeNull();
    });
});
