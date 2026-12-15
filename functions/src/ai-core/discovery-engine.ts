import { logger } from "firebase-functions/v2";
import { errorMessage } from "./redact";
import { isMockEnabled } from "./providers/mock";

/**
 * Google Cloud Discovery Engine (Vertex AI Search / GenAI App Builder) wrapper.
 *
 * Three features, each behind its own flag and each returning `null` (never throwing) when it is
 * switched off, unavailable, slow or fails, so callers always have a fallback:
 *   - searchProductKnowledge: Ask LinkedLoom product knowledge from a Data Store.
 *   - rankResearchCandidates: Autopilot Step 2, semantic ranking of candidate articles.
 *   - checkDraftGrounding:    Autopilot Step 6, how well each claim is supported by the source quotes.
 *
 * The SDK is loaded lazily (dynamic import) so it never slows cold starts or function discovery, and it
 * authenticates with Application Default Credentials. Nothing here logs queries, document text or secrets.
 * These calls are billed to the Google Cloud project (the GenAI App Builder credit), not to user credits.
 */

export type DiscoveryFeature = "search" | "rank" | "grounding";

const TIMEOUT_MS = 12_000;
/** Claims scoring below this are treated as not supported by the facts. */
export const GROUNDING_CITATION_THRESHOLD = 0.6;
const MAX_RANK_RECORDS = 200;
const MAX_FACTS = 200;
const MAX_TOP_K = 5;

const flag = (name: string) => process.env[name]?.trim().toLowerCase() === "true";

export interface DiscoveryEngineConfig {
    projectId: string;
    location: string;
    dataStoreId: string;
    rankModel: string;
}

export function discoveryEngineConfig(): DiscoveryEngineConfig {
    return {
        projectId: process.env.DISCOVERY_ENGINE_PROJECT_ID?.trim() || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || "",
        location: process.env.DISCOVERY_ENGINE_LOCATION?.trim() || "global",
        dataStoreId: process.env.DISCOVERY_ENGINE_DATA_STORE_ID?.trim() || "",
        rankModel: process.env.DISCOVERY_ENGINE_RANK_MODEL?.trim() || "semantic-ranker-default@latest",
    };
}

/**
 * Whether a feature may call Google. Off in mock mode and in the Functions emulator (so local runs and
 * tests never reach Google) unless DISCOVERY_ENGINE_ALLOW_EMULATOR=true, which lets a developer with
 * gcloud credentials try it locally.
 */
export function isDiscoveryEngineOn(feature: DiscoveryFeature): boolean {
    if (!flag("DISCOVERY_ENGINE_ENABLED")) return false;
    if (isMockEnabled()) return false;
    if (process.env.FUNCTIONS_EMULATOR === "true" && !flag("DISCOVERY_ENGINE_ALLOW_EMULATOR")) return false;
    const config = discoveryEngineConfig();
    if (!config.projectId) return false;
    if (feature === "search") return !!config.dataStoreId;
    if (feature === "rank") return flag("DISCOVERY_ENGINE_RANK_ENABLED");
    return flag("DISCOVERY_ENGINE_GROUNDING_ENABLED");
}

// ------------------------------------------------------------------ minimal structural client types
// Only what we call, so the SDK's large generated types stay out of our build and tests can mock freely.
type CallOptions = { timeout?: number; autoPaginate?: boolean };

interface SearchClient {
    search(request: Record<string, unknown>, options?: CallOptions): Promise<[unknown[] | null | undefined, unknown, { summary?: { summaryText?: string | null } | null } | null | undefined]>;
}
interface RankClient {
    rank(request: Record<string, unknown>, options?: CallOptions): Promise<[{ records?: Array<{ id?: string | null; score?: number | null }> | null }, ...unknown[]]>;
}
interface GroundingClient {
    checkGrounding(request: Record<string, unknown>, options?: CallOptions): Promise<[{
        supportScore?: number | null;
        citedChunks?: Array<{ index?: number | null }> | null;
        claims?: Array<{ claimText?: string | null; citationIndices?: number[] | null; groundingCheckRequired?: boolean | null; score?: number | null }> | null;
    }, ...unknown[]]>;
}

type SdkModule = {
    SearchServiceClient: new (options?: Record<string, unknown>) => SearchClient;
    RankServiceClient: new (options?: Record<string, unknown>) => RankClient;
    GroundedGenerationServiceClient: new (options?: Record<string, unknown>) => GroundingClient;
};

const clients: { search?: SearchClient; rank?: RankClient; grounding?: GroundingClient } = {};

/** Test hook: forget cached clients (they are cached per instance, like any SDK client). */
export function resetDiscoveryEngineClientsForTests() {
    delete clients.search;
    delete clients.rank;
    delete clients.grounding;
}

async function sdk(): Promise<SdkModule> {
    return (await import("@google-cloud/discoveryengine")) as unknown as SdkModule;
}

function clientOptions(location: string): Record<string, unknown> {
    return location === "global" ? {} : { apiEndpoint: `${location}-discoveryengine.googleapis.com` };
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
        return await Promise.race([
            work,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error("Discovery Engine request timed out.")), TIMEOUT_MS + 1000);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function logFailure(feature: DiscoveryFeature, error: unknown) {
    // Deliberately no query, document text or request body: only the feature and the (redacted) error.
    logger.warn("Discovery Engine call failed; using the fallback", { feature, error: errorMessage(error) });
}

// ------------------------------------------------------------------ 1. product knowledge search
export interface ProductSnippet {
    title: string;
    content: string;
    uri?: string;
}

export interface ProductKnowledgeResult {
    snippets: ProductSnippet[];
    summary?: string;
}

type ProtoValue = Record<string, unknown> | null | undefined;

/** protobuf Struct/Value (as returned by the Node client) → plain JS. Tolerates JSON-shaped input too. */
export function structToJs(value: unknown): unknown {
    if (value === null || value === undefined) return value ?? null;
    if (typeof value !== "object") return value;
    const v = value as ProtoValue & { fields?: Record<string, unknown>; values?: unknown[] };
    if (Array.isArray(value)) return value.map(structToJs);
    if (v!.fields && typeof v!.fields === "object") {
        return Object.fromEntries(Object.entries(v!.fields).map(([k, x]) => [k, structToJs(x)]));
    }
    if (Array.isArray(v!.values)) return v!.values.map(structToJs);
    const kind = typeof v!.kind === "string" ? (v!.kind as string) : undefined;
    if (kind === "nullValue") return null;
    const pick = (key: string) => (v as Record<string, unknown>)[key];
    const valueKeys = ["stringValue", "numberValue", "boolValue", "structValue", "listValue"];
    for (const key of kind ? [kind] : valueKeys) {
        const inner = pick(key);
        if (inner !== undefined && inner !== null) return structToJs(inner);
    }
    // Not a protobuf value: a plain JSON object (some client configurations return these).
    if (!kind && !valueKeys.some((key) => key in (v as object))) {
        return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, structToJs(x)]));
    }
    return null;
}

const stripTags = (text: string) => text.replace(/<[^>]*>/g, "").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function snippetsFromDocument(document: unknown): ProductSnippet[] {
    const doc = document as { derivedStructData?: unknown; structData?: unknown; content?: { uri?: string | null } | null } | null | undefined;
    if (!doc) return [];
    const derived = (structToJs(doc.derivedStructData) ?? {}) as Record<string, unknown>;
    const struct = (structToJs(doc.structData) ?? {}) as Record<string, unknown>;
    const title = String(derived.title ?? struct.title ?? "").trim();
    const uri = String(derived.link ?? doc.content?.uri ?? "").trim() || undefined;

    const texts: string[] = [];
    for (const key of ["snippets", "extractive_answers", "extractive_segments"]) {
        const items = derived[key];
        if (!Array.isArray(items)) continue;
        for (const item of items) {
            const record = item as Record<string, unknown>;
            const text = record.snippet ?? record.content;
            if (typeof text === "string" && text.trim()) texts.push(stripTags(text));
        }
    }
    if (!texts.length && typeof struct.content === "string") texts.push(stripTags(struct.content));
    return texts.filter(Boolean).slice(0, 2).map((content) => ({ title, content: content.slice(0, 800), ...(uri ? { uri } : {}) }));
}

/**
 * Search the product-knowledge Data Store. Returns `null` when disabled or on any error (callers fall
 * back to the curated FAQ). Snippets are plain text; the caller must still fence them before a prompt.
 */
export async function searchProductKnowledge(query: string, topK = 3): Promise<ProductKnowledgeResult | null> {
    if (!isDiscoveryEngineOn("search")) return null;
    const trimmed = query.trim().slice(0, 500);
    if (!trimmed) return null;
    try {
        const config = discoveryEngineConfig();
        const { SearchServiceClient } = await sdk();
        clients.search ??= new SearchServiceClient(clientOptions(config.location));
        const pageSize = Math.max(1, Math.min(MAX_TOP_K, Math.floor(topK)));
        const wantSummary = flag("DISCOVERY_ENGINE_SUMMARY_ENABLED");
        const [results, , response] = await withTimeout(
            clients.search.search(
                {
                    servingConfig: `projects/${config.projectId}/locations/${config.location}/collections/default_collection/dataStores/${config.dataStoreId}/servingConfigs/default_search`,
                    query: trimmed,
                    pageSize,
                    contentSearchSpec: {
                        snippetSpec: { returnSnippet: true },
                        ...(wantSummary ? { summarySpec: { summaryResultCount: pageSize, includeCitations: false, ignoreAdversarialQuery: true, ignoreNonSummarySeekingQuery: true } } : {}),
                    },
                    safeSearch: true,
                },
                { autoPaginate: false, timeout: TIMEOUT_MS }
            )
        );
        const snippets = (results ?? []).flatMap((r) => snippetsFromDocument((r as { document?: unknown }).document)).slice(0, pageSize);
        const summary = response?.summary?.summaryText?.trim();
        return { snippets, ...(summary ? { summary: stripTags(summary).slice(0, 1200) } : {}) };
    } catch (error) {
        logFailure("search", error);
        return null;
    }
}

// ------------------------------------------------------------------ 2. semantic ranking
export interface RankRecord {
    /** Keep ids short and unique (for example "c0", "c1"). */
    id: string;
    title: string;
    content: string;
}

export interface RankedRecord {
    id: string;
    score: number;
}

/**
 * Rank candidate articles against a query. Returns the ranked subset (highest score first) or `null` when
 * disabled or on error. Records the API drops are simply absent: callers keep their own order for those.
 */
export async function rankResearchCandidates(query: string, records: RankRecord[], topN?: number): Promise<RankedRecord[] | null> {
    if (!isDiscoveryEngineOn("rank")) return null;
    const trimmed = query.trim().slice(0, 1000);
    if (!trimmed || records.length < 2) return null;
    try {
        const config = discoveryEngineConfig();
        const { RankServiceClient } = await sdk();
        clients.rank ??= new RankServiceClient(clientOptions(config.location));
        const [response] = await withTimeout(
            clients.rank.rank(
                {
                    rankingConfig: `projects/${config.projectId}/locations/${config.location}/rankingConfigs/default_ranking_config`,
                    model: config.rankModel,
                    query: trimmed,
                    topN: Math.min(topN ?? records.length, records.length, MAX_RANK_RECORDS),
                    records: records.slice(0, MAX_RANK_RECORDS).map((r) => ({ id: r.id, title: r.title.slice(0, 300), content: r.content.slice(0, 1500) })),
                    ignoreRecordDetailsInResponse: true,
                },
                { timeout: TIMEOUT_MS }
            )
        );
        const known = new Set(records.map((r) => r.id));
        const ranked = (response.records ?? [])
            .filter((r): r is { id: string; score?: number | null } => typeof r.id === "string" && known.has(r.id))
            .map((r) => ({ id: r.id, score: typeof r.score === "number" ? r.score : 0 }))
            .sort((a, b) => b.score - a.score);
        return ranked.length ? ranked : null;
    } catch (error) {
        logFailure("rank", error);
        return null;
    }
}

// ------------------------------------------------------------------ 3. grounding check
export interface GroundingClaim {
    text: string;
    citedFactIndices: number[];
    supported: boolean;
}

export interface GroundingResult {
    /** 0–1: how much of the draft the facts support, as scored by Google. */
    supportScore: number;
    claims: GroundingClaim[];
}

/**
 * Score how well `facts` (here: verbatim source quotes) support `draftText`. Returns `null` when disabled or
 * on error. A claim that needs no grounding (an opinion, a question) counts as supported.
 */
export async function checkDraftGrounding(draftText: string, facts: Array<{ id: string; text: string }>): Promise<GroundingResult | null> {
    if (!isDiscoveryEngineOn("grounding")) return null;
    const answer = draftText.trim().slice(0, 4000);
    const usable = facts.filter((f) => f.text.trim()).slice(0, MAX_FACTS);
    if (!answer || !usable.length) return null;
    try {
        const config = discoveryEngineConfig();
        const { GroundedGenerationServiceClient } = await sdk();
        clients.grounding ??= new GroundedGenerationServiceClient(clientOptions(config.location));
        const [response] = await withTimeout(
            clients.grounding.checkGrounding(
                {
                    groundingConfig: `projects/${config.projectId}/locations/${config.location}/groundingConfigs/default_grounding_config`,
                    answerCandidate: answer,
                    facts: usable.map((f) => ({ factText: f.text.slice(0, 4000), attributes: { id: f.id } })),
                    groundingSpec: { citationThreshold: GROUNDING_CITATION_THRESHOLD, enableClaimLevelScore: true },
                },
                { timeout: TIMEOUT_MS }
            )
        );
        const chunks = response.citedChunks ?? [];
        const claims: GroundingClaim[] = (response.claims ?? [])
            .filter((c) => (c.claimText ?? "").trim())
            .map((c) => {
                const citedFactIndices = Array.from(new Set(
                    (c.citationIndices ?? [])
                        .map((i) => chunks[i]?.index)
                        .filter((n): n is number => typeof n === "number" && n >= 0 && n < usable.length)
                ));
                const needsGrounding = c.groundingCheckRequired !== false;
                const scoreOk = typeof c.score === "number" ? c.score >= GROUNDING_CITATION_THRESHOLD : true;
                return {
                    text: String(c.claimText).trim(),
                    citedFactIndices,
                    supported: !needsGrounding || (citedFactIndices.length > 0 && scoreOk),
                };
            });
        const supportScore = typeof response.supportScore === "number" ? Math.max(0, Math.min(1, response.supportScore)) : 0;
        return { supportScore, claims };
    } catch (error) {
        logFailure("grounding", error);
        return null;
    }
}
