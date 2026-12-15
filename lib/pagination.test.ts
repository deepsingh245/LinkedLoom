import { describe, expect, it } from "vitest";
import { clampPage, pageBounds, pageCount, pageWindow } from "./pagination";

describe("pageCount / clampPage", () => {
    it("is at least one page and rounds up", () => {
        expect(pageCount(0, 10)).toBe(1);
        expect(pageCount(10, 10)).toBe(1);
        expect(pageCount(11, 10)).toBe(2);
        expect(pageCount(5, 0)).toBe(1);
    });
    it("keeps a page inside the range", () => {
        expect(clampPage(0, 5)).toBe(1);
        expect(clampPage(9, 5)).toBe(5);
        expect(clampPage(Number.NaN, 5)).toBe(1);
        expect(clampPage(2.7, 5)).toBe(2);
    });
});

describe("pageBounds", () => {
    it("gives slice bounds and the 1-based range to show", () => {
        expect(pageBounds(1, 10, 25)).toEqual({ page: 1, count: 3, start: 0, end: 10, first: 1, last: 10 });
        expect(pageBounds(3, 10, 25)).toEqual({ page: 3, count: 3, start: 20, end: 25, first: 21, last: 25 });
    });
    it("handles an empty list and a page past the end", () => {
        expect(pageBounds(1, 10, 0)).toEqual({ page: 1, count: 1, start: 0, end: 0, first: 0, last: 0 });
        expect(pageBounds(9, 10, 25).page).toBe(3);
    });
});

describe("pageWindow", () => {
    it("lists every page when there are few", () => {
        expect(pageWindow(1, 1)).toEqual([1]);
        expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
    });
    it("skips the middle with gaps and keeps the ends and neighbours", () => {
        expect(pageWindow(1, 10)).toEqual([1, 2, "gap", 10]);
        expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
        expect(pageWindow(10, 10)).toEqual([1, "gap", 9, 10]);
    });
    it("shows a single skipped page instead of a gap", () => {
        expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, "gap", 10]);
    });
});
