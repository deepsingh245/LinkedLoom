import type { Post } from "@/types";

/**
 * Short, readable name for a post, used inside control names ("Edit post: …", "Post actions for …") so repeated
 * buttons in lists and grids are distinguishable for screen-reader, voice-control and browser-agent users.
 */
export function postLabel(post: Pick<Post, "content">, max = 60): string {
    const first = (post.content ?? "").split(/\n+/).find((line) => line.trim())?.trim() ?? "";
    if (!first) return "Untitled post";
    return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}
