import type { Post } from "@/types";

/** Content Studio picks this up once on load (see post-editor/index.tsx) and edits that post instead of creating a new one. */
export const EDITOR_HANDOFF_KEY = "draft_post";

/** Hand a post to Content Studio. Call before navigating to Routes.CREATE_POST. */
export function stashPostForEditor(post: Post) {
    localStorage.setItem(EDITOR_HANDOFF_KEY, JSON.stringify(post));
}
