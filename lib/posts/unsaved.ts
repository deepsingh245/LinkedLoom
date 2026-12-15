/**
 * Rules for the post editor's "unsaved changes" guard (UI: components/features/editor/UnsavedChangesDialog.tsx,
 * hook: lib/use-unsaved-changes-guard.ts). Kept free of React and the DOM so they can be unit-tested.
 */

export interface EditorSnapshotInput {
    content: string;
    subreddit: string;
    imageUrl: string | null;
}

/**
 * A comparable fingerprint of what a save writes. Tone is left out on purpose: it follows the user's preference
 * after load, and a tone change alone isn't worth interrupting someone for.
 */
export function editorSnapshot({ content, subreddit, imageUrl }: EditorSnapshotInput): string {
    return JSON.stringify([content, subreddit.trim(), imageUrl ?? null]);
}

/**
 * True when leaving the editor would lose something. A brand-new post with no text and no image has nothing to lose,
 * but an existing post counts even when its text was cleared.
 */
export function hasUnsavedChanges(args: { current: string; saved: string; isExistingPost: boolean; hasText: boolean; hasImage: boolean }): boolean {
    if (args.current === args.saved) return false;
    return args.isExistingPost || args.hasText || args.hasImage;
}

export interface ClickInfo {
    href: string;
    target?: string | null;
    download?: boolean;
    button: number;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
}

/**
 * The in-app destination (path, query and hash) of a link click that would leave the current page, or null when the
 * click should go through: another tab or window, a download, an external site, or the same page (including a #hash jump).
 */
export function guardedDestination(click: ClickInfo, currentUrl: string): string | null {
    if (click.button !== 0 || click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return null;
    if (click.download) return null;
    if (click.target && click.target !== "_self") return null;
    let from: URL;
    let to: URL;
    try {
        from = new URL(currentUrl);
        to = new URL(click.href, currentUrl);
    } catch {
        return null;
    }
    if (to.protocol !== "http:" && to.protocol !== "https:") return null;
    if (to.origin !== from.origin) return null;
    if (to.pathname === from.pathname && to.search === from.search) return null;
    return `${to.pathname}${to.search}${to.hash}`;
}
