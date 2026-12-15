import { describe, expect, it } from "vitest";
import { editorSnapshot, guardedDestination, hasUnsavedChanges, type ClickInfo } from "./unsaved";

const HERE = "https://app.example.com/create?x=1";
const click = (over: Partial<ClickInfo> = {}): ClickInfo => ({ href: "/schedule", button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...over });

describe("editorSnapshot", () => {
    it("changes with the saved fields and ignores surrounding whitespace in the subreddit", () => {
        const base = { content: "Hello", subreddit: "", imageUrl: null };
        expect(editorSnapshot(base)).toBe(editorSnapshot({ ...base }));
        expect(editorSnapshot({ ...base, content: "Hello!" })).not.toBe(editorSnapshot(base));
        expect(editorSnapshot({ ...base, imageUrl: "https://x/y.png" })).not.toBe(editorSnapshot(base));
        expect(editorSnapshot({ ...base, subreddit: " r/x " })).toBe(editorSnapshot({ ...base, subreddit: "r/x" }));
    });
});

describe("hasUnsavedChanges", () => {
    const same = editorSnapshot({ content: "a", subreddit: "", imageUrl: null });
    const other = editorSnapshot({ content: "ab", subreddit: "", imageUrl: null });
    it("is false when nothing differs from the last save", () => {
        expect(hasUnsavedChanges({ current: same, saved: same, isExistingPost: true, hasText: true, hasImage: false })).toBe(false);
    });
    it("is true for a changed existing post, even when its text was cleared", () => {
        expect(hasUnsavedChanges({ current: other, saved: same, isExistingPost: true, hasText: false, hasImage: false })).toBe(true);
    });
    it("is true for a new post once it has text or an image, false while it is empty", () => {
        expect(hasUnsavedChanges({ current: other, saved: same, isExistingPost: false, hasText: true, hasImage: false })).toBe(true);
        expect(hasUnsavedChanges({ current: other, saved: same, isExistingPost: false, hasText: false, hasImage: true })).toBe(true);
        expect(hasUnsavedChanges({ current: other, saved: same, isExistingPost: false, hasText: false, hasImage: false })).toBe(false);
    });
});

describe("guardedDestination", () => {
    it("returns the path, query and hash of an in-app link to another page", () => {
        expect(guardedDestination(click({ href: "/schedule?tab=drafts#top" }), HERE)).toBe("/schedule?tab=drafts#top");
        expect(guardedDestination(click({ href: "https://app.example.com/calendar" }), HERE)).toBe("/calendar");
    });
    it("lets the same page, hash jumps and query-only links through", () => {
        expect(guardedDestination(click({ href: "/create?x=1" }), HERE)).toBeNull();
        expect(guardedDestination(click({ href: "#preview" }), HERE)).toBeNull();
    });
    it("lets external links, new tabs, downloads, modified clicks and non-web schemes through", () => {
        expect(guardedDestination(click({ href: "https://other.example.org/" }), HERE)).toBeNull();
        expect(guardedDestination(click({ target: "_blank" }), HERE)).toBeNull();
        expect(guardedDestination(click({ download: true }), HERE)).toBeNull();
        expect(guardedDestination(click({ ctrlKey: true }), HERE)).toBeNull();
        expect(guardedDestination(click({ metaKey: true }), HERE)).toBeNull();
        expect(guardedDestination(click({ button: 1 }), HERE)).toBeNull();
        expect(guardedDestination(click({ href: "mailto:a@b.co" }), HERE)).toBeNull();
    });
});
