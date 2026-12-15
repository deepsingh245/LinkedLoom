import { checkDraftGrounding, rankResearchCandidates } from "../../ai-core/discovery-engine";

/**
 * Autopilot's two uses of Google Discovery Engine, kept apart from pipeline.ts so they are easy to test.
 * Both are strictly additive and fall back to the existing behaviour on any problem:
 *   - rankShortlist: reorders already-filtered articles by relevance (Step 2). It never removes one.
 *   - groundDraft:   an extra support score for a draft that already passed every other check (Step 6).
 *                    It can lower the quality score; it can never accept or reject a draft by itself.
 */

/** How many filtered articles are ranked before the shortlist is cut to what Step 3 fetches. */
export const RANK_POOL_MAX = 30;

export interface RankInput {
    title: string;
    summary: string;
}

/** Order `items` by semantic relevance to the persona's topics and keywords. `ranked` is false when nothing changed. */
export async function rankShortlist<T extends RankInput>(
    items: T[],
    research: { topics: string[]; keywords: string[] }
): Promise<{ items: T[]; ranked: boolean }> {
    if (items.length < 2) return { items, ranked: false };
    const query = [...research.topics, ...research.keywords].filter(Boolean).join(", ");
    const result = await rankResearchCandidates(
        query,
        items.map((item, i) => ({ id: `c${i}`, title: item.title, content: item.summary || item.title })),
        items.length
    );
    if (!result) return { items, ranked: false };

    const order = result.map((r) => Number(r.id.slice(1))).filter((i) => Number.isInteger(i) && i >= 0 && i < items.length);
    const seen = new Set(order);
    // Anything the API did not return keeps its original place, after the ranked ones.
    const rest = items.map((_, i) => i).filter((i) => !seen.has(i));
    return { items: [...order, ...rest].map((i) => items[i]), ranked: true };
}

export interface DraftGrounding {
    /** 0–1, as scored by Google. */
    score: number;
    claims: number;
    /** Up to three claims the facts did not support (short text, for the stored quality note). */
    unsupported: string[];
}

const CONTEXT_CHUNK = 3500;
const CONTEXT_CHUNKS_MAX = 6;

/** Verbatim source quotes (and the author's company context) as grounding facts. */
export function groundingFacts(
    cited: Array<{ id: string; claims: Array<{ quote: string }> }>,
    companyContext: string
): Array<{ id: string; text: string }> {
    const facts = cited.flatMap((doc) => doc.claims.map((c, i) => ({ id: `${doc.id}:${i}`, text: c.quote })));
    for (let i = 0; i * CONTEXT_CHUNK < companyContext.length && i < CONTEXT_CHUNKS_MAX; i++) {
        facts.push({ id: `context:${i}`, text: companyContext.slice(i * CONTEXT_CHUNK, (i + 1) * CONTEXT_CHUNK) });
    }
    return facts.filter((f) => f.text.trim());
}

export async function groundDraft(
    post: string,
    cited: Array<{ id: string; claims: Array<{ quote: string }> }>,
    companyContext: string
): Promise<DraftGrounding | null> {
    const result = await checkDraftGrounding(post, groundingFacts(cited, companyContext));
    if (!result) return null;
    return {
        score: result.supportScore,
        claims: result.claims.length,
        unsupported: result.claims.filter((c) => !c.supported).slice(0, 3).map((c) => c.text.slice(0, 160)),
    };
}
