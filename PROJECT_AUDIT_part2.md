# CampusFind Audit — Source Appendix

Full file snapshots from the audited source. Credential-like literal values have been replaced with `[REDACTED]`; no `.env` file or database is included.

## `src/ai/matcher.ts` (full source snapshot; 444 lines)

```ts
import { analyzeText, extractAlertAnchors, extractKinds, hasBanglaScript, tokenizeNormalized, type TextAnalysis } from "./banglish";
import { getEmbeddingProvider } from "./provider";

const BOILERPLATE_DESCRIPTION = /no additional public details provided\.?/gi;
export const PUBLISHED_MATCH_SCORE = 55;
const LEXICAL_RECORD = "[campusfind:scorer:v1:lexical]";
const NEURAL_RECORD = "[campusfind:scorer:v1:neural-assisted]";

function publicDescription(description: string): string {
  return description.replace(BOILERPLATE_DESCRIPTION, " ").trim();
}

function comparableText(item: MatchableItem): string {
  return `${item.title} ${item.description}`
    .replace(BOILERPLATE_DESCRIPTION, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isValidVector(vector: unknown): vector is number[] {
  if (!Array.isArray(vector) || vector.length === 0) return false;
  if (!vector.every((value) => typeof value === "number" && Number.isFinite(value))) return false;
  return vector.some((value) => value !== 0);
}

const DETAIL_PARTS = new Set([
  "body", "wallet", "purse", "zipper", "handle", "cap", "lid", "wheel", "case", "cover", "sleeve",
  "strap", "tag", "sticker", "panel", "panels", "kapor", "cloth", "zip", "pull", "jack", "receiver", "leaf", "star", "panda", "bottle", "mouse",
  "key", "keys", "glasses", "choshma", "হাতল", "ঢাকনা", "ক্যাপ", "চাকা", "কেস", "স্টিকার", "পাতা", "প্যানেল", "কাপড়", "কাপড়", "হুইল", "closure",
]);
const DETAIL_PART_ALIASES = new Map([
  ["panels", "panel"], ["kapor", "panel"], ["cloth", "panel"], ["প্যানেল", "panel"], ["কাপড়", "panel"], ["কাপড়", "panel"],
  ["zip", "zipper"], ["pull", "zipper"], ["cap", "closure"], ["lid", "closure"], ["হুইল", "wheel"],
]);
const CONFLICT_PARTS = new Set(["body", "zipper", "handle", "closure", "cap", "lid", "wheel", "panel", "panels", "key", "keys", "প্যানেল", "কাপড়", "কাপড়"]);
const ATTRIBUTE_ALIASES = new Map<string, string>([
  ["black", "black"], ["kalo", "black"], ["কালো", "black"],
  ["brown", "brown"], ["badami", "brown"], ["বাদামী", "brown"], ["বাদামি", "brown"],
  ["blue", "blue"], ["nil", "blue"], ["neel", "blue"], ["নীল", "blue"], ["cobalt", "blue"], ["navy", "blue"],
  ["red", "red"], ["lal", "red"], ["লাল", "red"],
  ["white", "white"], ["sada", "white"], ["shada", "white"], ["সাদা", "white"],
  ["green", "green"], ["shobuj", "green"], ["sobuj", "green"], ["সবুজ", "green"],
  ["yellow", "yellow"], ["holud", "yellow"], ["হলুদ", "yellow"],
  ["grey", "grey"], ["gray", "grey"], ["ধূসর", "grey"],
  ["silver", "silver"], ["rupali", "silver"], ["রুপালি", "silver"], ["রূপালি", "silver"],
  ["brass", "brass"], ["পিতল", "brass"],
]);
const GENERIC_DETAIL_WORDS = new Set(
  "a an the and or but with this that was were lost found missing item object thing wallet purse bag backpack bottle water earbuds earbud earphones headphones key keys glasses umbrella mouse black brown blue red white green yellow grey gray silver brass leather"
    .split(" "),
);
const DISTINCTIVE_CONCEPTS = new Set(["closure_cap", "crescent_mark", "wired", "wireless"]);

function extractAttributeBindings(text: string, analysis: TextAnalysis): Set<string> {
  if (analysis.colorAmbiguous) return new Set();
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .filter(Boolean);
  const bindings = new Set<string>();
  const partName = (word: string) => {
    const stem = word.replace(/(?:ের|টা|টি|টা)$/u, "");
    return DETAIL_PART_ALIASES.get(stem) ?? stem;
  };
  const addBinding = (attribute: string, word: string) => {
    const part = partName(word);
    if (DETAIL_PARTS.has(word) || DETAIL_PARTS.has(part)) bindings.add(`${attribute}:${part}`);
  };
  for (let i = 0; i < words.length; i++) {
    const attribute = ATTRIBUTE_ALIASES.get(words[i]);
    if (!attribute || (!analysis.colors.includes(attribute) && attribute !== "brass")) continue;
    for (let j = i + 1; j <= Math.min(i + 4, words.length - 1); j++) {
      addBinding(attribute, words[j]);
    }
    for (let j = Math.max(0, i - 4); j < i; j++) {
      addBinding(attribute, words[j]);
    }
  }
  return bindings;
}

function conflictingBindings(a: Set<string>, b: Set<string>): boolean {
  const attributesByPart = (bindings: Set<string>) => {
    const parts = new Map<string, Set<string>>();
    for (const binding of bindings) {
      const separator = binding.indexOf(":");
      const attribute = binding.slice(0, separator), part = binding.slice(separator + 1);
      const values = parts.get(part) ?? new Set<string>();
      values.add(attribute);
      parts.set(part, values);
    }
    return parts;
  };
  const partsA = attributesByPart(a), partsB = attributesByPart(b);
  for (const [part, attributesA] of partsA) {
    const attributesB = partsB.get(part);
    if (!attributesB || !CONFLICT_PARTS.has(part)) continue;
    if (![...attributesA].some((attribute) => attributesB.has(attribute))) return true;
  }
  return false;
}

function detectConflict(a: TextAnalysis, b: TextAnalysis, bindingsA = new Set<string>(), bindingsB = new Set<string>()): string | null {
  if (a.kinds.length > 0 && b.kinds.length > 0 && !a.kinds.some((kind) => b.kinds.includes(kind))) {
    return `Incompatible item type (${a.kinds[0].replace(/_/g, " ")} vs ${b.kinds[0].replace(/_/g, " ")})`;
  }
  if (a.models.length > 0 && b.models.length > 0 && !a.models.some((model) => b.models.includes(model))) {
    return `Conflicting model details (${a.models[0]} vs ${b.models[0]})`;
  }
  const contradiction =
    a.negatedOnly.find((concept) => b.concepts.includes(concept)) ??
    b.negatedOnly.find((concept) => a.concepts.includes(concept));
  if (contradiction) {
    return `Contradicting details (${contradiction.replace(/_/g, " ")})`;
  }
  if ((a.concepts.includes("wired") && b.concepts.includes("wireless")) ||
    (a.concepts.includes("wireless") && b.concepts.includes("wired"))) {
    return "Contradicting details (wired vs wireless)";
  }
  if (!a.colorAmbiguous && !b.colorAmbiguous && a.colors.length > 0 && b.colors.length > 0) {
    if (!a.colors.some((color) => b.colors.includes(color))) {
      return `Different color details (${a.colors[0]} vs ${b.colors[0]})`;
    }
  }
  if (conflictingBindings(bindingsA, bindingsB)) return "Conflicting part details";
  return null;
}

export interface MatchableItem {
  title: string;
  description: string;
  category: string;
  zone: string;
  locationDetail?: string;
  occurredAt?: number;
  embedding?: number[] | null;
  embeddingJson?: string | null;
}

export interface MatchResult {
  score: number; // 0 - 99
  reasons: string[]; // Includes a final storage tag; describeMatch returns the public reasons.
  alertEvidence: boolean;
  breakdown: {
    text: number;
    zone: number;
    category: number;
    time: number;
  };
}

export function buildItemText(item: Pick<MatchableItem, "title" | "description" | "category" | "zone" | "locationDetail">): string {
  return [item.title, publicDescription(item.description), item.category, item.zone, item.locationDetail || ""]
    .map((field) => field.trim())
    .filter(Boolean)
    .join(" · ");
}

export async function getEmbedding(text: string): Promise<number[] | null> {
  try {
    const provider = getEmbeddingProvider();
    const vector = await provider.embedText(text);
    return isValidVector(vector) ? vector : null;
  } catch {
    return null;
  }
}

export function parseEmbedding(item: MatchableItem): number[] | null {
  if (isValidVector(item.embedding)) return item.embedding;
  if (!item.embeddingJson) return null;
  try {
    const parsed = JSON.parse(item.embeddingJson);
    return isValidVector(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return 0;
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

function lexicalSimilarity(textA: string, textB: string, a = analyzeText(textA), b = analyzeText(textB)) {
  const tokensA = tokenizeNormalized(textA, a.concepts);
  const tokensB = tokenizeNormalized(textB, b.concepts);
  const sharedConcepts = a.concepts.filter((c) => b.concepts.includes(c));

  let overlap = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) {
      overlap += tok.startsWith("concept:") ? 2.2 : 1;
    }
  }

  const denom = Math.max(1, Math.min(tokensA.size, tokensB.size) + 1.5);
  const tokenScore = Math.min(1, overlap / denom);
  const conceptBoost = sharedConcepts.length > 0 ? Math.min(0.45, 0.25 + sharedConcepts.length * 0.12) : 0;

  return {
    score: Math.min(1, Math.max(tokenScore, tokenScore * 0.65 + conceptBoost)),
    sharedConcepts,
  };
}

function computeTimeScore(timeA?: number, timeB?: number): { score: number; label: string | null } {
  if (!timeA || !timeB || !Number.isFinite(timeA) || !Number.isFinite(timeB)) return { score: 0, label: null };
  const diffHours = Math.abs(timeA - timeB) / (3600 * 1000);
  if (diffHours === 0) return { score: 1.0, label: "Same occurrence time" };
  if (diffHours < 1) return { score: 1.0, label: "Reported less than 1h apart" };
  if (diffHours <= 3) return { score: 1.0, label: `Reported ${Math.round(diffHours)}h apart` };
  if (diffHours <= 12) return { score: 0.8, label: `Reported ${Math.round(diffHours)}h apart` };
  if (diffHours <= 48) return { score: 0.55, label: "Reported within 2 days" };
  if (diffHours <= 168) return { score: 0.3, label: null };
  return { score: 0.1, label: null };
}

function sameField(a: string, b: string): boolean {
  return Boolean(a.trim()) && a.trim().toLowerCase() === b.trim().toLowerCase();
}

const publicComparisonFields = [
  ["title", "Title"], ["description", "Description"], ["category", "Category"],
  ["zone", "Zone"], ["locationDetail", "Location detail"], ["occurredAt", "Occurrence time (UTC)"],
] as const;

function comparisonValue(item: MatchableItem, key: typeof publicComparisonFields[number][0]) {
  if (key === "occurredAt") return item.occurredAt && Number.isFinite(new Date(item.occurredAt).getTime()) ? item.occurredAt : null;
  const value = item[key]?.trim();
  if (key === "description" && /^no additional public details provided\.?$/i.test(value || "")) return null;
  return value || null;
}

// Existing API consumers receive compact summaries; the table uses the full typed values, never these quotes.
function summaryQuote(value: string | number | null): string {
  if (value === null) return "not specified";
  const text = typeof value === "number" ? new Date(value).toISOString() : value;
  return JSON.stringify(text.length > 120 ? `${text.slice(0, 117)}...` : text);
}

export function describeMatch(lost: MatchableItem, found: MatchableItem, storedReasons: string[]) {
  const tag = storedReasons.at(-1);
  const method = tag === NEURAL_RECORD ? "neural-assisted" : tag === LEXICAL_RECORD ? "lexical" : "unrecorded";
  const shared: string[] = [], different: string[] = [], missing: string[] = [];
  // Report broad item kinds, not inferred object/accessory colors. Quote what each reporter said.
  const foundKinds = extractKinds(comparableText(found));
  const sharedKinds = extractKinds(comparableText(lost)).filter((kind) => foundKinds.includes(kind)).map((kind) => kind.replace(/_/g, " "));
  if (sharedKinds.length) shared.push(`Both texts mention: ${sharedKinds.join(", ")}`);
  const fields = publicComparisonFields.map(([key, label]) => {
    const a = comparisonValue(lost, key), b = comparisonValue(found, key);
    const same = typeof a === "string" && typeof b === "string" ? sameField(a, b) : a === b;
    const state = a === null || b === null ? "missing" : same ? "shared" : "different";
    if (state === "shared") shared.push(`${label}: ${summaryQuote(a)}`);
    else if (a === null && b === null) missing.push(`${label}: neither report specified it`);
    else (state === "different" ? different : missing).push(`${label}: lost ${summaryQuote(a)}; found ${summaryQuote(b)}`);
    return { key, state, lost: a, found: b } as const;
  });
  return { reasons: method === "unrecorded" ? storedReasons : storedReasons.slice(0, -1), evidence: { method, shared, different, missing, fields, sharedKinds } as const };
}

// A full time-signal's lead (10 points), even over a runner-up below the publish cutoff.
// Do not promote a lower candidate just because the leader has no distinguishing evidence.
export function selectAlertCandidate<T extends { score: number; alertEvidence: boolean }>(rankedOrUnsorted: readonly T[]): T | undefined {
  let best: T | undefined;
  let runnerUp = -Infinity;
  for (const candidate of rankedOrUnsorted) {
    if (!best || candidate.score > best.score) {
      runnerUp = best?.score ?? -Infinity;
      best = candidate;
    } else runnerUp = Math.max(runnerUp, candidate.score);
  }
  return best && best.alertEvidence && best.score >= PUBLISHED_MATCH_SCORE && best.score - runnerUp >= 10 ? best : undefined;
}

/**
 * Multi-signal hybrid scoring:
 *   0.58 * S_text + 0.18 * S_zone + 0.14 * S_category + 0.10 * S_time
 */
export function computeMatch(a: MatchableItem, b: MatchableItem): MatchResult {
  const textA = comparableText(a);
  const textB = comparableText(b);

  const aText = analyzeText(textA), bText = analyzeText(textB);
  const bindingsA = extractAttributeBindings(textA, aText);
  const bindingsB = extractAttributeBindings(textB, bText);
  const conflict = detectConflict(aText, bText, bindingsA, bindingsB);
  if (conflict || !textA || !textB) {
    return {
      score: 0,
      reasons: conflict ? [conflict, LEXICAL_RECORD] : [LEXICAL_RECORD],
      alertEvidence: false,
      breakdown: { text: 0, zone: 0, category: 0, time: 0 },
    };
  }

  const embA = parseEmbedding(a);
  const embB = parseEmbedding(b);
  const lex = lexicalSimilarity(textA, textB, aText, bText);
  const tokensA = tokenizeNormalized(textA, aText.concepts);
  const tokensB = tokenizeNormalized(textB, bText.concepts);
  const sharedSpecific = new Set(
    [...tokensA].filter((token) => !token.startsWith("concept:") && !GENERIC_DETAIL_WORDS.has(token) && tokensB.has(token)),
  );
  const sharedModels = aText.models.filter((model) => bText.models.includes(model));
  const matchingBindings = [...bindingsA].filter((binding) => bindingsB.has(binding));
  const distinctiveBindings = matchingBindings.filter((binding) => CONFLICT_PARTS.has(binding.slice(binding.indexOf(":") + 1)));
  const sharedConceptCount = lex.sharedConcepts.length;
  const detailEvidence = sharedModels.length > 0 || distinctiveBindings.length > 1 ||
    (distinctiveBindings.length > 0 && sharedConceptCount >= 3);

  let textScore = lex.score;
  let usedNeural = false;

  if (embA && embB && embA.length === embB.length) {
    const neural = cosineSimilarity(embA, embB);
    // Blend neural embedding similarity with concept-aware lexical signal
    const blended = 0.72 * neural + 0.28 * lex.score;
    textScore = detailEvidence ? Math.max(blended, lex.score) : blended;
    usedNeural = true;
  }

  // Preserve a concrete lexical detail when a broad embedding prefers a lookalike.
  const detailBoost = detailEvidence
    ? Math.min(0.16, distinctiveBindings.length * 0.06 + Math.min(0.08, sharedSpecific.size * 0.035))
    : 0;
  textScore = Math.min(1, textScore + detailBoost);

  // Metadata (zone/category/time) alone must never create a suggestion.
  if (textScore <= 0) {
    return {
      score: 0,
      reasons: [usedNeural ? NEURAL_RECORD : LEXICAL_RECORD],
      alertEvidence: false,
      breakdown: { text: 0, zone: 0, category: 0, time: 0 },
    };
  }

  const sameZone = sameField(a.zone, b.zone);
  const zoneScore = sameZone ? 1.0 : 0.0;

  const sameCategory = sameField(a.category, b.category);
  const categoryScore = sameCategory ? 1.0 : 0.0;

  const time = computeTimeScore(a.occurredAt, b.occurredAt);

  // Weak generic text must not become a publishable lead solely through matching metadata.
  const sharedKind = aText.kinds.some((kind) => bText.kinds.includes(kind));
  const metadataScale = sharedKind && sharedConceptCount <= 1 && lex.score < 0.55 && !detailEvidence ? 0.35 : 1;
  const rawScore =
    0.58 * textScore + metadataScale * (0.18 * zoneScore + 0.14 * categoryScore + 0.1 * time.score);

  const finalScore =
    textScore < 0.12 && a.category.trim() && b.category.trim() && !sameCategory
      ? Math.round(rawScore * 55)
      : Math.min(98, Math.round(rawScore * 100) + (detailEvidence
        ? Math.min(10, sharedModels.length * 6 + distinctiveBindings.length * 4 + Math.min(4, sharedSpecific.size * 2))
        : 0));

  const reasons: string[] = [];
  const isCrossLingual = hasBanglaScript(textA) !== hasBanglaScript(textB);

  if (isCrossLingual && textScore >= 0.35) {
    reasons.push("Cross-lingual NLP (BN↔EN)");
  } else if (textScore >= 0.4) {
    reasons.push(
      usedNeural
        ? `Semantic match (${Math.round(textScore * 100)}%)`
        : lex.sharedConcepts.length > 0
        ? `Matched: ${lex.sharedConcepts.slice(0, 2).join(", ").replace(/_/g, " ")}`
        : "Strong text match"
    );
  }

  if (sameZone) reasons.push(`Same zone (${a.zone})`);
  if (sameCategory) reasons.push(`Same category (${a.category})`);
  if (time.label) reasons.push(time.label);

  const anchors = extractAlertAnchors(a.title, publicDescription(a.description), aText);
  const foundAnchors = extractAlertAnchors(b.title, publicDescription(b.description), bText);
  const sharedDistinctiveConcept = lex.sharedConcepts.some((concept) => DISTINCTIVE_CONCEPTS.has(concept));
  const alertEvidence = (anchors.size > 0 && Array.from(foundAnchors).some((key) => anchors.has(key))) ||
    distinctiveBindings.length >= 2 || (distinctiveBindings.length > 0 && sharedDistinctiveConcept);
  return {
    score: finalScore,
    reasons: [...reasons.slice(0, 4), usedNeural ? NEURAL_RECORD : LEXICAL_RECORD],
    alertEvidence,
    breakdown: {
      text: Math.round(textScore * 100),
      zone: Math.round(zoneScore * 100),
      category: Math.round(categoryScore * 100),
      time: Math.round(time.score * 100),
    },
  };
}

export async function scoreSearchQuery(query: string, item: MatchableItem, queryEmbedding: () => Promise<number[] | null>): Promise<{ score: number; reason: string | null }> {
  const qLower = query.trim().toLowerCase();
  const haystack = `${item.title} ${item.description} ${item.zone} ${item.locationDetail || ""} ${item.category}`.toLowerCase();

  // Direct substring match gets top priority
  if (haystack.includes(qLower)) {
    return { score: 1.0, reason: null };
  }

  const lex = lexicalSimilarity(query, `${item.title} ${item.description} ${item.zone} ${item.category}`);
  const crossLingual = hasBanglaScript(query) !== hasBanglaScript(`${item.title} ${item.description}`);

  const itemEmb = parseEmbedding(item);
  if (itemEmb) {
    const qEmb = await queryEmbedding();
    if (qEmb && qEmb.length === itemEmb.length) {
      const neural = cosineSimilarity(qEmb, itemEmb);
      const blended = 0.68 * neural + 0.32 * lex.score;
      if (blended >= 0.38) {
        return {
          score: blended,
          reason: crossLingual ? "Matched via BN↔EN AI" : `Semantic ${Math.round(blended * 100)}%`,
        };
      }
    }
  }

  if (lex.score >= 0.3) {
    return {
      score: lex.score,
      reason: crossLingual ? "Matched via BN↔EN" : "Concept match",
    };
  }

  return { score: 0, reason: null };
}
```

## `src/ai/provider.ts` (full source snapshot; 156 lines)

```ts
import { config, IS_VERCEL } from "../config";
import { normalizeForEmbedding } from "./banglish";

export interface EmbeddingProvider {
  readonly name: string;
  embedText(text: string): Promise<number[] | null>;
}

/**
 * 1. Google Gemini Embedding API (fast, serverless-friendly, excellent Bangla + English)
 */
class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async embedText(text: string): Promise<number[] | null> {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: normalizeForEmbedding(text) }] },
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { embedding?: { values?: number[] } };
      return data.embedding?.values ?? null;
    } catch {
      return null;
    }
  }
}

/**
 * 2. OpenAI Embedding API (serverless-friendly)
 */
class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly name = "openai";
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async embedText(text: string): Promise<number[] | null> {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: normalizeForEmbedding(text),
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
      return data.data?.[0]?.embedding ?? null;
    } catch {
      return null;
    }
  }
}

/**
 * 3. Local ONNX Multilingual Transformer via @huggingface/transformers (zero API keys)
 * Runs Xenova/paraphrase-multilingual-MiniLM-L12-v2 directly inside Node.js.
 */
class LocalTransformersProvider implements EmbeddingProvider {
  readonly name = "local-onnx";
  private extractorPromise: Promise<any> | null = null;
  private failed = false;

  private async getExtractor() {
    if (this.failed) return null;
    if (!this.extractorPromise) {
      this.extractorPromise = (async () => {
        try {
          const { pipeline } = await import("@huggingface/transformers");
          return await pipeline(
            "feature-extraction",
            "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
            { dtype: "q8" }
          );
        } catch (err) {
          console.warn("[AI] Local Transformers.js unavailable, falling back to cross-lingual lexical scorer.");
          this.failed = true;
          return null;
        }
      })();
    }
    return this.extractorPromise;
  }

  async embedText(text: string): Promise<number[] | null> {
    const extractor = await this.getExtractor();
    if (!extractor) return null;
    try {
      const output = await extractor(normalizeForEmbedding(text), {
        pooling: "mean",
        normalize: true,
      });
      return Array.from(output.data as Float32Array);
    } catch {
      return null;
    }
  }
}

/**
 * 4. Built-in Lexical Fallback (returns null embedding so matcher uses concept+token similarity)
 */
class LexicalOnlyProvider implements EmbeddingProvider {
  readonly name = "lexical-crosslingual";
  async embedText(): Promise<number[] | null> {
    return null;
  }
}

let cachedProvider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (cachedProvider) return cachedProvider;

  const mode = config.aiProvider;
  if (mode === "gemini" && config.geminiApiKey) {
    cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
  } else if (mode === "openai" && config.openaiApiKey) {
    cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
  } else if (mode === "local") {
    cachedProvider = new LocalTransformersProvider();
  } else if (mode === "lexical") {
    cachedProvider = new LexicalOnlyProvider();
  } else {
    // "auto": pick best available for the current runtime
    if (config.geminiApiKey) {
      cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
    } else if (config.openaiApiKey) {
      cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
    } else if (!IS_VERCEL) {
      cachedProvider = new LocalTransformersProvider();
    } else {
      cachedProvider = new LexicalOnlyProvider();
    }
  }

  return cachedProvider;
}
```

## `src/network/matching.ts` (full source snapshot; 41 lines)

```ts
import { locationRelevance } from './places';
import { computeMatch } from '../ai/matcher';
export const WEIGHTS = { text: .44, attributes: .16, location: .16, time: .14, image: .10 };
export interface PublicReport {
    id: string;
    type: string;
    title: string;
    description: string;
    category: string;
    place_id: string;
    occurred_at: number;
    color: string;
    brand: string;
    model: string;
    size: string;
    image_feature?: string;
}
export function evidenceFor(lost: PublicReport, found: PublicReport, options: {
    image?: boolean;
} = {}) {
    // Explicit projection: private verification material never enters the matcher.
    const project = (r: PublicReport) => ({ title: r.title, description: r.description, category: r.category, zone: r.place_id, occurredAt: r.occurred_at });
    const base = computeMatch(project(lost), project(found));
    const attributes = (['color', 'brand', 'model', 'size'] as const).map(key => ({
        key, lost: lost[key], found: found[key], status: !lost[key] || !found[key] ? 'unknown' : lost[key].toLowerCase() === found[key].toLowerCase() ? 'matched' : 'mismatched',
    }));
    const known = attributes.filter(a => a.status !== 'unknown');
    const delta = found.occurred_at - lost.occurred_at;
    const imageAvailable = options.image !== false && /^[01]{64}$/.test(lost.image_feature || '') && /^[01]{64}$/.test(found.image_feature || '');
    const imageScore = imageAvailable ? 1 - [...lost.image_feature!].filter((bit, i) => bit !== found.image_feature![i]).length / 64 : 0;
    const raw = { text: base.breakdown.text / 100, attributes: known.length ? known.filter(a => a.status === 'matched').length / known.length : 0,
        location: locationRelevance(lost.place_id, found.place_id), time: delta >= 0 ? Math.exp(-delta / (7 * 86400000)) : 0, image: imageScore };
    const signals = Object.entries(WEIGHTS).map(([key, weight]) => ({ key, raw: raw[key as keyof typeof raw], normalized: raw[key as keyof typeof raw], weight,
        contribution: raw[key as keyof typeof raw] * weight * 100, flag: key === 'image' && !imageAvailable ? 'missing public photo or image signal disabled' : key === 'attributes' && !known.length ? 'missing data' : raw[key as keyof typeof raw] === 0 ? 'mismatch or missing data' : null }));
    const contradiction = attributes.some(a => ['color', 'model'].includes(a.key) && a.status === 'mismatched');
    const score = base.score === 0 || contradiction ? 0 : Math.round(signals.reduce((s, x) => s + x.contribution, 0));
    return { version: 1, score, signals, attributes, reasons: [lost.place_id === found.place_id ? 'Same place' : 'Different places', delta < 0 ? 'Found before loss: check dates' : 'Found after loss', 'Public details only'],
        mode: 'Deterministic lexical fallback', image: imageAvailable ? 'Public-photo perceptual fingerprint; not semantic image model inference' : 'Image signal unavailable or disabled; contributes zero',
        whyNotHigher: contradiction ? 'Public attributes conflict' : imageAvailable ? 'A perceptual fingerprint compares appearance, not identity; missing public attributes earn no points' : 'Public image signal is missing or disabled; missing attributes earn no points',
        humanVerification: 'Possible match. Humans verify ownership.' };
}
```

## `src/routes/items.ts` (full source snapshot; 477 lines)

```ts
import crypto from "node:crypto";
import { and, asc, desc, eq, getTableColumns, gte, ne, or, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db";
import { claims, items, matchColumns, matchDismissals, matches, notifications, users } from "../db/schema";
import { buildItemText, computeMatch, describeMatch, getEmbedding, PUBLISHED_MATCH_SCORE, scoreSearchQuery, selectAlertCandidate } from "../ai/matcher";
import { getSessionUser } from "../services/auth";
import { cleanupUploadedImage, processUploadedImage } from "../services/media";
import { sendAlertEmail } from "../services/email";
import { assertReportEditable, disposeOldMedia, isReportEditable, prepareEditMedia, reconcileMatchesForItem, reportEditDeadline } from "../services/report-edit";
import { config } from "../config";
import { can } from "../domain/authorization";
import { privateLocation } from "../services/location";
import { evaluateWatchersForReport } from "../services/watchlists";

export const itemRoutes = new Hono();

const jpegPrefix = "data:image/jpeg;base64,";
// Don't pull the private original or an inline JPEG for each listing into the application.
const { privateImageUrl: _original, privateLocationDetail: _exactLocation, ...columns } = getTableColumns(items);
const reportColumns = { ...columns, publicImageUrl: sql<string | null>`CASE WHEN ${items.publicImageUrl} LIKE 'data:image/jpeg;base64,%' THEN ${jpegPrefix} ELSE ${items.publicImageUrl} END` };
const CAMPUS_UTC_OFFSET = "+06:00";
const visualMap: Record<string, string> = {
  "ID Card": "id-card",
  Electronics: "airpods",
  Wallet: "wallet",
  Keys: "keys",
  Accessories: "watch",
};
const isoDateTime = z.iso.datetime({ offset: true });
const textField = z.string().trim().default("");
const publicFields = z.object({
  type: textField, title: textField, description: textField, locationDetail: textField,
  category: textField, zone: textField,
});

// Campus times are entered in Asia/Dhaka (UTC+06:00). Date-only and zone-less
// values are treated as campus local time; explicit Z/offset values are honored.
export function parseCampusDateTime(input: unknown): number | null {
  if (typeof input === "number") return Number.isInteger(input) && Number.isFinite(new Date(input).getTime()) ? input : null;
  if (typeof input !== "string") return null;
  const value = input.trim().toUpperCase().replace(" ", "T");
  if (!value) return null;
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = hasZone
    ? value
    : /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00${CAMPUS_UTC_OFFSET}`
      : `${value}${CAMPUS_UTC_OFFSET}`;
  // Date.parse alone rolls impossible dates (e.g. February 30) into the next month.
  const iso = normalized.replace(/(T\d{2}:\d{2})(?=Z|[+-])/, "$1:00").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  if (!isoDateTime.safeParse(iso).success) return null;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

async function readReport(c: Context, previous?: typeof items.$inferSelect) {
  const multipart = c.req.header("content-type")?.includes("multipart/form-data");
  const body = await (multipart ? c.req.parseBody() : c.req.json()).catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HTTPException(400, { message: "Invalid report form." });
  const raw = body.occurredAt === undefined ? previous?.occurredAt : body.occurredAt;
  // Non-null storage: empty category/zone and occurrence timestamp 0 mean unknown, not a match signal.
  const occurredAt = raw === undefined || (typeof raw === "string" && !raw.trim()) ? 0 : parseCampusDateTime(raw);
  if (occurredAt === null) throw new HTTPException(400, { message: "Enter a valid occurrence date and time." });
  const parsed = publicFields.safeParse(previous ? {
     type: previous.type, title: previous.title, description: previous.description, category: previous.category,
     zone: previous.zone, locationDetail: previous.privateLocationDetail || previous.locationDetail, ...body,
   } : body);
  return { body, multipart, occurredAt, fields: parsed.success ? parsed.data : null };
}

function publicLocation(item: { zone: string; locationDetail?: string }): string {
  return [item.zone.trim(), item.locationDetail?.trim() || ""].filter(Boolean).join(" · ") || "Location not specified";
}

function publicThumbnail(item: Pick<typeof items.$inferSelect, "id" | "publicImageUrl" | "updatedAt">) {
  return item.publicImageUrl?.startsWith(jpegPrefix)
    ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}`
    : item.publicImageUrl;
}

type PublicItemRow = Omit<typeof items.$inferSelect, "privateImageUrl" | "locationDetail" | "privateLocationDetail">
  & Partial<Pick<typeof items.$inferSelect, "locationDetail" | "privateLocationDetail">>;

function sanitizePublicItem(item: PublicItemRow, viewerId?: string | null, viewerRole?: string) {
  const canSeePrivate = Boolean(viewerId && (viewerId === item.userId || viewerRole === "staff"));
  const exact = canSeePrivate ? (item.locationDetail || item.privateLocationDetail || "").trim() : "";
  const visibleLocation: { zone: string; locationDetail?: string } = canSeePrivate
    ? { zone: item.zone, locationDetail: exact }
    : { zone: item.zone };
  return {
    id: item.id,
    userId: item.userId,
    title: item.title,
    type: item.type,
    category: item.category,
    zone: item.zone,
    location: publicLocation(visibleLocation),
    description: item.description,
    verifyPrompt:
      item.verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
    custody: item.custody,
    sensitive: item.sensitive,
    publicImageUrl: publicThumbnail(item),
    visualType: item.visualType,
    step: item.step,
    status: item.status,
    occurredAt: item.occurredAt,
    createdAt: item.createdAt,
    // Private verification answer is ONLY visible to the poster or campus staff
     ...(canSeePrivate ? {
       privateVerificationDetail: item.privateVerificationDetail,
       ...(exact ? { locationDetail: exact } : {}),
     } : {}),
  };
}

// GET /api/items (Live Feed + Hybrid Bilingual Semantic Search)
itemRoutes.get("/", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const type = c.req.query("type") || "ALL";
  const category = c.req.query("category") || "ALL";
  const zone = c.req.query("zone") || "ALL";
  const sort = c.req.query("sort") === "oldest" ? "oldest" : "newest";
  const user = await getSessionUser(c);

  const filtered = await db.select(reportColumns).from(items).where(and(
    type === "ALL" ? undefined : eq(items.type, type),
    category === "ALL" ? undefined : eq(items.category, category),
    zone === "ALL" ? undefined : eq(items.zone, zone),
  )).orderBy(sort === "oldest" ? asc(items.createdAt) : desc(items.createdAt));

  if (q) {
    let embedding: ReturnType<typeof getEmbedding> | undefined;
    const queryEmbedding = () => embedding ??= getEmbedding(q);
    const scored = await Promise.all(
      filtered.map(async (item) => {
        const res = await scoreSearchQuery(q, item, queryEmbedding);
        return { item, searchScore: res.score, searchReason: res.reason };
      })
    );

    const matched = scored
      .filter((x) => x.searchScore > 0)
      .sort((a, b) => b.searchScore - a.searchScore);

    return c.json({
      items: matched.map((x) => ({
        ...sanitizePublicItem(x.item, user?.id, user?.role),
        searchReason: x.searchReason,
      })),
    });
  }

  return c.json({
    items: filtered.map((item) => sanitizePublicItem(item, user?.id, user?.role)),
  });
});

// POST /api/items/preview-matches (Live AI Match Preview while typing)
itemRoutes.post("/preview-matches", async (c) => {
  if (!await getSessionUser(c)) return c.json({ error: "Sign in to preview matches." }, 401);
  const { fields, occurredAt } = await readReport(c);
  if (!fields) return c.json({ candidates: [] });
  const { type, title, description, category, zone, locationDetail } = fields;
  if ((type !== "LOST" && type !== "FOUND") || (!title && !description)) return c.json({ candidates: [] });
  const oppositeType = type === "LOST" ? "FOUND" : "LOST";
  const candidates = await db.select({ ...matchColumns, publicImageUrl: reportColumns.publicImageUrl, updatedAt: items.updatedAt, sensitive: items.sensitive })
    .from(items).where(and(eq(items.type, oppositeType), ne(items.status, "RETURNED")));

  const draftEmbedding = candidates.some((i) => i.embeddingJson) ? await getEmbedding(buildItemText(fields)) : null;
  const draftItem = {
    title,
    description,
    category,
    zone,
    locationDetail,
    occurredAt,
    embedding: draftEmbedding,
  };

  const ranked = candidates
    .map((candidate) => ({ candidate, ...computeMatch(draftItem, candidate) }))
    .filter((x) => x.score >= 42)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ candidate, score, reasons }) => ({
      id: candidate.id, title: candidate.title, type: candidate.type, category: candidate.category, zone: candidate.zone,
      location: publicLocation(candidate), createdAt: candidate.createdAt, score,
      publicImageUrl: publicThumbnail(candidate), sensitive: candidate.sensitive,
      ...describeMatch(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, reasons),
    }));

  return c.json({ candidates: ranked });
});

// GET /api/items/matches (AI Match Suggestions Dashboard)
itemRoutes.get("/matches", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to view matches." }, 401);
  const allMatches = await db.select().from(matches).where(gte(matches.score, PUBLISHED_MATCH_SCORE)).orderBy(desc(matches.score));
  const allItems = await db.select(reportColumns).from(items);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const personalDismissals = await db.select().from(matchDismissals).where(eq(matchDismissals.userId, user.id));
  const dismissedIds = new Set(personalDismissals.map((dismissal) => dismissal.matchId));

  const hydrated = allMatches
    .filter((m) => !dismissedIds.has(m.id))
    .map((m) => {
      const lost = itemMap.get(m.lostItemId);
      const found = itemMap.get(m.foundItemId);
      if (!lost || !found || lost.status === "RETURNED" || found.status === "RETURNED") return null;
      return {
        id: m.id,
        score: m.score,
        ...describeMatch(lost, found, JSON.parse(m.reasonsJson) as string[]),
        lostReport: sanitizePublicItem(lost),
        foundCandidate: sanitizePublicItem(found),
      };
    })
    .filter(Boolean);

  return c.json({ matches: hydrated });
});

// PATCH /api/items/matches/:id/dismiss
itemRoutes.patch("/matches/:id/dismiss", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to dismiss a suggestion for your account." }, 401);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ dismissed: z.boolean().optional().default(true) }).safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid dismissal value." }, 400);
  const [match] = await db.select().from(matches).where(eq(matches.id, id));
  if (!match) return c.json({ error: "Match not found." }, 404);
  const dismissed = parsed.data.dismissed;
  if (dismissed) {
    await db.insert(matchDismissals).values({ matchId: id, userId: user.id }).onConflictDoNothing();
  } else {
    await db.delete(matchDismissals).where(and(eq(matchDismissals.matchId, id), eq(matchDismissals.userId, user.id)));
  }
  return c.json({ ok: true, id, dismissed });
});

// POST /api/items/matches/rescore (Explicit refresh; no polling, no alert replay)
itemRoutes.post("/matches/rescore", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to refresh match scores." }, 401);

  const updated = await db.transaction(async (tx) => {
    const allMatches = await tx.select().from(matches);
    const itemMap = new Map((await tx.select(matchColumns).from(items)).map((item) => [item.id, item]));
    let count = 0;
    for (const match of allMatches) {
      const lost = itemMap.get(match.lostItemId);
      const found = itemMap.get(match.foundItemId);
      if (!lost || !found || lost.status === "RETURNED" || found.status === "RETURNED") continue;
      const result = computeMatch(lost, found);
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq(matches.id, match.id));
      count++;
    }
    return count;
  });
  return c.json({ ok: true, updated });
});

itemRoutes.get("/:id/thumbnail", async (c) => {
  const [row] = await db.select({ jpeg: items.publicImageUrl }).from(items).where(eq(items.id, c.req.param("id")));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});

// Exact location is private to the report owner and campus staff.
itemRoutes.get("/:id/private-location", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to view the exact location." }, 401);
  const [item] = await db.select().from(items).where(eq(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "Item not found" }, 404);
  if (!can(user, "report.readPrivate", { ownerId: item.userId })) {
    return c.json({ error: "You do not have access to the exact location." }, 403);
  }
  return c.json(privateLocation(item, user));
});

// PATCH /api/items/:id (Owner edit window)
itemRoutes.patch("/:id", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to edit this report." }, 401);
  const id = c.req.param("id");
  const [item] = await db.select().from(items).where(eq(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);

  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims)
      .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1),
  ]);
  assertReportEditable(item, user.id, Boolean(claim), config.reportEditWindowHours);

  const { body, multipart, occurredAt, fields } = await readReport(c, item);
  const conflict = "The report revision does not match. Refresh the report and review your changes before saving again.";
  const revision = body.expectedUpdatedAt;
  if (revision !== undefined && revision !== item.updatedAt && revision !== String(item.updatedAt)) {
    return c.json({ error: conflict }, 409);
  }
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, locationDetail } = fields;
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  if (multipart && body.photo instanceof File && body.photo.size > config.maxPhotoBytes) {
    return c.json({ error: `Images must be at most ${config.maxPhotoBytes / 1048576} MiB.` }, 400);
  }
  const custody = String(body.custody ?? item.custody).toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const privateVerificationDetail = String(body.privateVerificationDetail ?? item.privateVerificationDetail).trim();
  const requestedSensitive = (body.sensitive === undefined ? item.sensitive : multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const uploaded = multipart && body.photo instanceof File ? body.photo : null;
  const sensitive = uploaded ? requestedSensitive : item.sensitive || requestedSensitive;
  const media = await prepareEditMedia(item, uploaded, sensitive);
  let persisted = false;
  try {
    const embedding = await getEmbedding(buildItemText({ title, description, category, zone }));
      const result = await db.transaction(async (tx) => {
      const now = Date.now();
      const write = await tx.update(items).set({
        title, description, category, zone, locationDetail, privateLocationDetail: locationDetail, custody,
        privateVerificationDetail, sensitive, occurredAt, visualType: visualMap[category] || "generic",
        embeddingJson: embedding ? JSON.stringify(embedding) : null, updatedAt: Math.max(now, item.updatedAt + 1),
        ...media,
      }).where(and(eq(items.id, id), eq(items.updatedAt, item.updatedAt)));
      if (write.rowsAffected !== 1) throw new HTTPException(409, { message: conflict });
      const [afterWrite] = await tx.select().from(items).where(eq(items.id, id));
      const [freshClaim] = await tx.select({ id: claims.id }).from(claims)
        .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1);
      assertReportEditable(afterWrite, user.id, Boolean(freshClaim), config.reportEditWindowHours);
      const matchesUpdated = await reconcileMatchesForItem(tx, afterWrite, embedding, now);
      const step = matchesUpdated > 0 ? 2 : 1;
      await tx.update(items).set({ step }).where(eq(items.id, id));
      return {
        item: { ...sanitizePublicItem({ ...afterWrite, step }, user.id, user.role), editedAt: afterWrite.updatedAt },
        matchesUpdated,
      };
    });
    persisted = true;
    if (media) disposeOldMedia(item, media);
    return c.json({ ok: true, ...result });
  } catch (error) {
    if (media && !persisted) disposeOldMedia(media, item);
    throw error;
  }
});

// GET /api/items/:id
itemRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const user = await getSessionUser(c);
  const [item] = await db.select().from(items).where(eq(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims)
      .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1),
  ]);
  return c.json({
    item: {
      ...sanitizePublicItem(item, user?.id, user?.role),
      canEdit: isReportEditable(item, user?.id ?? null, Boolean(claim), config.reportEditWindowHours),
      editDeadline: reportEditDeadline(item.createdAt, config.reportEditWindowHours),
      editedAt: item.updatedAt || null,
    },
  });
});

// POST /api/items (Create report; Found reports require a photo)
itemRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to publish a report." }, 401);

  const { body, multipart, occurredAt, fields } = await readReport(c);
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, locationDetail } = fields;
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const type = fields.type.toUpperCase() === "FOUND" ? "FOUND" : "LOST";
  const privateVerificationDetail = String(body.privateVerificationDetail || "").trim();
  const verifyPrompt = String(body.verifyPrompt || "").trim();
  const custody = String(body.custody || "").toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const sensitive = (multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const photo = multipart && body.photo instanceof File ? body.photo : null;
  if (type === "FOUND" && !photo?.size) return c.json({ error: "Choose a non-empty photo of the found item before publishing." }, 400);
  if (photo && photo.size > config.maxPhotoBytes) return c.json({ error: `Images must be at most ${config.maxPhotoBytes / 1048576} MiB.` }, 400);
  const processed = photo ? await processUploadedImage(Buffer.from(await photo.arrayBuffer()), sensitive) : null;
  let persisted = false;
  try {

  const id = `CF-${crypto.randomUUID()}`;
  const now = Date.now();
  const embedding = await getEmbedding(
    buildItemText({ title, description, category, zone })
  );

  const newItem = {
    id,
    userId: user.id,
    title,
    type,
    category,
     zone,
     locationDetail,
     privateLocationDetail: locationDetail,
     description: description || "No additional public details provided.",
    privateVerificationDetail,
    verifyPrompt:
      verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
    custody,
    sensitive,
    publicImageUrl: processed?.publicImageUrl ?? null,
    privateImageUrl: processed?.privateImageUrl ?? null,
    visualType: visualMap[category] || "generic",
    embeddingJson: embedding ? JSON.stringify(embedding) : null,
    step: 1,
    status: "OPEN",
    occurredAt,
    createdAt: now,
    updatedAt: 0,
  };

  const result = await db.transaction(async (tx) => {
    await tx.insert(items).values(newItem);
    const oppositeType = type === "LOST" ? "FOUND" : "LOST";
    const candidates = await tx.select(matchColumns).from(items).where(and(eq(items.type, oppositeType), ne(items.status, "RETURNED")));
    const scoreInput = { ...fields, occurredAt, embedding };
    const comparisons = candidates.map((candidate) => ({ candidate, ...computeMatch(scoreInput, candidate) }));
    let bestMatchScore = 0;
    for (const { candidate, score, reasons } of comparisons) {
      if (score < PUBLISHED_MATCH_SCORE) continue;
      const lost = type === "LOST" ? newItem : candidate;
      const found = type === "FOUND" ? newItem : candidate;
      bestMatchScore = Math.max(bestMatchScore, score);
      await tx.insert(matches).values({ id: `M-${crypto.randomUUID()}`, lostItemId: lost.id, foundItemId: found.id,
        score, reasonsJson: JSON.stringify(reasons), dismissed: false, createdAt: now });
      if (newItem.step < 2) {
        await tx.update(items).set({ step: 2 }).where(eq(items.id, newItem.id));
        newItem.step = 2;
      }
      if (candidate.step < 2) await tx.update(items).set({ step: 2 }).where(eq(items.id, candidate.id));
    }

    const top = selectAlertCandidate(comparisons);
    if (top && top.candidate.status === "OPEN" && top.candidate.userId !== user.id) {
      const lost = type === "LOST" ? newItem : top.candidate;
      const found = type === "FOUND" ? newItem : top.candidate;
      const [lostOwner] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, lost.userId));
      if (lostOwner) {
        const label = `Match score: ${top.score}/100`;
        const message = `Your lost report "${lost.title}" is similar to "${found.title}". This ranking is not proof of ownership. Review it: ${config.appUrl}/#matches`;
        await tx.insert(notifications).values({ id: `notif-${crypto.randomUUID()}`, userId: lostOwner.id,
          title: label, message, itemId: found.id, read: false, createdAt: now });
        return { bestMatchScore, alert: { email: lostOwner.email, title: `[CampusFind] ${label} for "${lost.title}"`, message } };
      }
    }
    return { bestMatchScore, alert: null };
  });
   persisted = true;
   await evaluateWatchersForReport(id);
   if (result.alert) await sendAlertEmail(result.alert.email, result.alert.title, result.alert.message);

  return c.json(
    {
      item: sanitizePublicItem(newItem, user.id, user.role),
      matchesCreated: result.bestMatchScore >= PUBLISHED_MATCH_SCORE,
      bestMatchScore: result.bestMatchScore,
    },
    201
  );
  } catch (error) {
    if (processed && !persisted) cleanupUploadedImage(processed);
    throw error;
  }
});
```

## `src/routes/claims.ts` (full source snapshot; 316 lines)

```ts
import crypto from "node:crypto";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db";
import { claims, items, matches, notifications, users } from "../db/schema";
import { getSessionUser } from "../services/auth";
import { sendAlertEmail } from "../services/email";
import { issuePickupCode, matchesPickupCode, openPickupCode } from "../services/pickup-code";
import { config } from "../config";

export const claimRoutes = new Hono();

const createClaimSchema = z.object({
  itemId: z.string().trim().min(1),
  lostItemId: z.string().trim().min(1),
  proofText: z.string().trim().min(3).max(1000),
});

const reviewClaimSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewerNote: z.string().max(500).optional().default(""),
  lostItemId: z.string().trim().min(1).optional(),
  reissue: z.boolean().optional().default(false),
});

const handoverSchema = z.object({
  handoverCode: z.string().transform((s) => s.replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 0x09e6))).pipe(z.string().regex(/^\d{6}$/)),
});

const CODE_TTL = 24 * 3600 * 1000;
const MAX_CODE_ATTEMPTS = 5;

async function updateReportState(tx: Pick<typeof db, "select" | "update">, itemIds: Array<string | null>) {
  const ids = [...new Set(itemIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return;
  const reports = await tx.select({ id: items.id, status: items.status }).from(items);
  const reportMap = new Map(reports.map((item) => [item.id, item]));
  const activeClaims = await tx.select().from(claims).where(and(
    inArray(claims.status, ["PENDING", "APPROVED"]),
    or(inArray(claims.itemId, ids), inArray(claims.lostItemId, ids))
  ));
  const linkedMatches = await tx.select().from(matches).where(or(inArray(matches.lostItemId, ids), inArray(matches.foundItemId, ids)));
  for (const id of ids) {
    if (!reportMap.has(id) || reportMap.get(id)!.status === "RETURNED") continue;
    const claimed = activeClaims.some((claim) => claim.itemId === id || claim.lostItemId === id);
    const matched = linkedMatches.some((match) =>
      (match.lostItemId === id || match.foundItemId === id) &&
      reportMap.get(match.lostItemId)?.status !== "RETURNED" && reportMap.get(match.foundItemId)?.status !== "RETURNED"
    );
    await tx.update(items).set({ status: claimed ? "CLAIMED" : "OPEN", step: claimed ? 3 : matched ? 2 : 1 }).where(eq(items.id, id));
  }
}

// POST /api/claims (Claimant submits private ownership proof -> Step 3)
claimRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Please sign in to submit an ownership claim." }, 401);

  const body = await c.req.json().catch(() => null);
  const parsed = createClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Select your LOST report and provide a clear ownership proof." }, 400);

  const result = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq(items.id, parsed.data.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.type !== "FOUND") throw new HTTPException(400, { message: "Ownership claims must target a FOUND report." });
    if (item.userId === user.id) throw new HTTPException(400, { message: "You cannot submit a claim on your own report." });
    if (item.status === "RETURNED") throw new HTTPException(409, { message: "This item has already been returned." });
    const [lost] = await tx.select().from(items).where(eq(items.id, parsed.data.lostItemId));
    if (!lost || lost.type !== "LOST") throw new HTTPException(400, { message: "Select a valid LOST report." });
    if (lost.userId !== user.id) throw new HTTPException(403, { message: "The LOST report must belong to you." });
    if (lost.status === "RETURNED") throw new HTTPException(409, { message: "Your LOST report is already resolved." });
    const winners = await tx.select().from(claims).where(and(
      inArray(claims.status, ["APPROVED", "COMPLETED"]), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lost.id))
    ));
    if (winners.length) throw new HTTPException(409, { message: "One of these reports already has an approved ownership claim." });
    const duplicate = await tx.select().from(claims).where(and(eq(claims.itemId, item.id), eq(claims.claimantId, user.id), inArray(claims.status, ["PENDING", "APPROVED"])));
    if (duplicate.length) throw new HTTPException(409, { message: "You already have an active claim for this item." });
    const now = Date.now();
    const claimId = `CLM-${crypto.randomUUID()}`;
    await tx.insert(claims).values({ id: claimId, itemId: item.id, lostItemId: lost.id, claimantId: user.id,
      proofText: parsed.data.proofText, status: "PENDING", createdAt: now, updatedAt: now });
    await tx.update(items).set({ step: 3, status: "CLAIMED" }).where(inArray(items.id, [item.id, lost.id]));
    const [poster] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, item.userId));
    if (poster) await tx.insert(notifications).values({
      id: `notif-${crypto.randomUUID()}`, userId: poster.id, title: "New Ownership Verification Claim",
      message: "Ownership proof was submitted for your report. Review it in My Activity.",
      itemId: item.id, read: false, createdAt: now,
    });
    return { claimId, poster };
  });
  if (result.poster) {
    await sendAlertEmail(
      result.poster.email,
      "[CampusFind] Ownership claim submitted",
      `Ownership proof was submitted for your report. Sign in to review it in My Activity: ${config.appUrl}/#activity`
    );
  }

  return c.json({ ok: true, claimId: result.claimId }, 201);
});

// GET /api/claims/my-activity (My Reports, My Outgoing Claims, Incoming Claims to Review)
claimRoutes.get("/my-activity", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

   const allItems = await db.select({ id: items.id, userId: items.userId, title: items.title, type: items.type,
     status: items.status, step: items.step, zone: items.zone, category: items.category,
    custody: items.custody, privateVerificationDetail: items.privateVerificationDetail, createdAt: items.createdAt }).from(items).orderBy(desc(items.createdAt));
  const allClaims = await db.select().from(claims).orderBy(desc(claims.createdAt));
  const allUsers = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId }).from(users);

  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const myReports = allItems
    .filter((i) => i.userId === user.id || user.role === "staff")
    .map((i) => ({
      id: i.id,
      title: i.title,
      type: i.type,
      category: i.category,
      zone: i.zone,
       location: i.zone || "Location not specified",
      custody: i.custody,
      step: i.step,
      status: i.status,
      privateVerificationDetail: i.privateVerificationDetail,
      createdAt: i.createdAt,
    }));

  const outgoingClaims = allClaims
    .filter((cl) => cl.claimantId === user.id)
    .map((cl) => {
      const item = itemMap.get(cl.itemId);
      const poster = item ? userMap.get(item.userId) : null;
      const expired = !cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now();
      const locked = cl.handoverAttempts >= MAX_CODE_ATTEMPTS;
      return {
        id: cl.id,
        itemId: cl.itemId,
        lostItemId: cl.lostItemId,
        lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
        itemTitle: item?.title || "Unknown Item",
        itemZone: item?.zone || "",
        custody: item?.custody || "FINDER",
        proofText: cl.proofText,
        status: cl.status,
        // Claimant sees handover code & finder contact ONLY after approval
        handoverCode: cl.status === "APPROVED" && !expired && !locked && cl.handoverCode !== null ? openPickupCode(cl.id, cl.handoverCode) : null,
        handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
        handoverAttempts: cl.handoverAttempts,
        handoverExpired: cl.status === "APPROVED" && expired,
        handoverLocked: cl.status === "APPROVED" && locked,
        contactEmail: cl.status === "APPROVED" ? poster?.email : null,
        reviewerNote: cl.reviewerNote,
        createdAt: cl.createdAt,
      };
    });

  const incomingClaims = allClaims
    .filter((cl) => {
      const item = itemMap.get(cl.itemId);
      if (!item) return false;
      return item.userId === user.id || user.role === "staff";
    })
    .map((cl) => {
      const item = itemMap.get(cl.itemId)!;
      const claimant = userMap.get(cl.claimantId);
      return {
        id: cl.id,
        itemId: cl.itemId,
        itemStatus: item.status,
        lostItemId: cl.lostItemId,
        lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
        claimantId: cl.claimantId,
        eligibleLostReports: cl.lostItemId ? [] : allItems.filter((report) => report.type === "LOST" && report.userId === cl.claimantId && report.status !== "RETURNED").map((report) => ({ id: report.id, title: report.title })),
        itemTitle: item.title,
        itemType: item.type,
        privateVerificationDetail: item.privateVerificationDetail || "(None provided)",
        claimantName: claimant?.name || "Student",
        claimantEmail: claimant?.email || "",
        claimantStudentId: claimant?.studentId || "",
        proofText: cl.proofText,
        status: cl.status,
        handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
        handoverAttempts: cl.handoverAttempts,
        handoverExpired: cl.status === "APPROVED" && (!cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now()),
        handoverLocked: cl.status === "APPROVED" && cl.handoverAttempts >= MAX_CODE_ATTEMPTS,
        reviewerNote: cl.reviewerNote,
        createdAt: cl.createdAt,
      };
    });

  return c.json({ myReports, outgoingClaims, incomingClaims });
});

// PATCH /api/claims/:id/review (Finder / Desk Approves or Rejects claim)
claimRoutes.patch("/:id/review", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = reviewClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid review decision." }, 400);

  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq(claims.id, id));
    if (!claim) throw new HTTPException(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException(403, { message: "Only the reporter or campus desk can review this claim." });
    if (claim.status === "COMPLETED" || item.status === "RETURNED") throw new HTTPException(409, { message: "This handover is already completed." });
    if (claim.status === "REJECTED") {
      if (parsed.data.decision === "REJECTED") return { status: claim.status };
      throw new HTTPException(409, { message: "A rejected claim cannot be approved. Submit a new claim." });
    }
    if (claim.status === "APPROVED" && parsed.data.decision === "REJECTED") throw new HTTPException(409, { message: "An approved claim cannot be reversed through claim review." });
    const now = Date.now();
    let lostItemId = claim.lostItemId;
    let storedCode: string | null = null;
    if (parsed.data.decision === "APPROVED") {
      lostItemId ||= parsed.data.lostItemId || null;
      if (!lostItemId) throw new HTTPException(400, { message: "Select the corresponding claimant-owned LOST report before approval." });
      if (claim.lostItemId && parsed.data.lostItemId && claim.lostItemId !== parsed.data.lostItemId) throw new HTTPException(400, { message: "An existing report association cannot be changed." });
      const [lost] = await tx.select().from(items).where(eq(items.id, lostItemId));
      if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException(400, { message: "The LOST and FOUND association is invalid." });
      if (lost.status === "RETURNED") throw new HTTPException(409, { message: "The LOST report has already been resolved." });
      const winners = await tx.select().from(claims).where(and(inArray(claims.status, ["APPROVED", "COMPLETED"]), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lostItemId))));
      if (winners.some((winner) => winner.id !== id)) throw new HTTPException(409, { message: "Another claim is already approved for one of these reports." });
      if (claim.status === "APPROVED" && !parsed.data.reissue) {
        if (!claim.lostItemId) {
          await tx.update(claims).set({ lostItemId }).where(eq(claims.id, id));
          await updateReportState(tx, [item.id, lostItemId]);
        }
        return { status: claim.status };
      }
      if (claim.status === "APPROVED" && claim.handoverCodeExpiresAt && claim.handoverCodeExpiresAt > now && claim.handoverAttempts < MAX_CODE_ATTEMPTS) throw new HTTPException(409, { message: "The pickup code is still active. Renew only an expired or locked code." });
      storedCode = issuePickupCode(id, claim.handoverCode);
    }
    await tx.update(claims).set({ status: parsed.data.decision, lostItemId, handoverCode: storedCode,
      handoverCodeExpiresAt: storedCode ? now + CODE_TTL : null, handoverAttempts: 0,
      reviewerNote: parsed.data.reviewerNote, updatedAt: now }).where(eq(claims.id, id));
    await updateReportState(tx, [item.id, lostItemId]);
    const [claimant] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, claim.claimantId));
    if (claimant) await tx.insert(notifications).values({
      id: `notif-${crypto.randomUUID()}`, userId: claimant.id,
      title: storedCode ? parsed.data.reissue ? "Pickup Code Renewed" : "Ownership Approved - Handover Code Ready" : "Verification Claim Rejected",
      message: storedCode ? "Your claim was approved. View your pickup code in My Activity." : "Your claim was not approved. View the review in My Activity.",
      itemId: item.id, read: false, createdAt: now,
    });
    return { status: parsed.data.decision, claimant };
  });
  if ("claimant" in result && result.claimant) await sendAlertEmail(result.claimant.email,
    "[CampusFind] Ownership claim update",
    result.status === "APPROVED"
      ? `Your claim was approved. Sign in to view your pickup code in My Activity: ${config.appUrl}/#activity`
      : `Your ownership claim was rejected. View My Activity for details: ${config.appUrl}/#activity`
  );
  return c.json({ ok: true, status: result.status });
});

// POST /api/claims/:id/complete-handover (Finder / Desk verifies 6-digit code -> Step 4 Returned)
claimRoutes.post("/:id/complete-handover", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = handoverSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Enter the 6-digit handover code." }, 400);

  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq(claims.id, id));
    if (!claim) throw new HTTPException(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq(items.id, claim.itemId));
    if (!item) throw new HTTPException(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException(403, { message: "Only the finder or campus desk can complete handover." });
    if (claim.status === "COMPLETED") return { ok: true as const };
    if (claim.status !== "APPROVED") throw new HTTPException(409, { message: "This claim is not approved for pickup." });
    const now = Date.now();
    if (!claim.handoverCodeExpiresAt || claim.handoverCodeExpiresAt <= now) return { ok: false as const, status: 400 as const, error: "The handover code has expired. Renew it before pickup." };
    if (claim.handoverAttempts >= MAX_CODE_ATTEMPTS) return { ok: false as const, status: 429 as const, error: "The handover code is locked after five incorrect attempts. Renew it before pickup." };
    if (!matchesPickupCode(id, claim.handoverCode, parsed.data.handoverCode)) {
      // Return normally so the failed attempt commits rather than rolling back.
      await tx.update(claims).set({ handoverAttempts: claim.handoverAttempts + 1, updatedAt: now }).where(eq(claims.id, id));
      return { ok: false as const, status: 400 as const, error: "Invalid handover code." };
    }
    const [lost] = claim.lostItemId ? await tx.select().from(items).where(eq(items.id, claim.lostItemId)) : [];
    if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException(409, { message: "Link the corresponding claimant-owned LOST report before handover." });
    if (item.status === "RETURNED" || lost.status === "RETURNED") throw new HTTPException(409, { message: "One of these reports is already resolved." });
    const competing = await tx.select().from(claims).where(and(eq(claims.status, "PENDING"), or(eq(claims.itemId, item.id), eq(claims.lostItemId, lost.id))));
    await tx.update(claims).set({ status: "COMPLETED", handoverCode: null, handoverCodeExpiresAt: null, updatedAt: now }).where(eq(claims.id, id));
    await tx.update(items).set({ step: 4, status: "RETURNED" }).where(inArray(items.id, [item.id, lost.id]));
    if (competing.length) {
      await tx.update(claims).set({ status: "REJECTED", handoverCode: null, handoverCodeExpiresAt: null,
        reviewerNote: "Another ownership claim completed the handover.", updatedAt: now }).where(inArray(claims.id, competing.map((other) => other.id)));
      await updateReportState(tx, competing.flatMap((other) => [other.itemId, other.lostItemId]));
      await tx.insert(notifications).values(competing.map((other) => ({
        id: `notif-${crypto.randomUUID()}`, userId: other.claimantId, title: "Verification Claim Rejected",
        message: "An associated item was returned through another ownership claim.", itemId: other.itemId, read: false, createdAt: now,
      })));
    }
    await tx.insert(notifications).values([...new Set([claim.claimantId, item.userId])].map((userId) => ({
      id: `notif-${crypto.randomUUID()}`, userId, title: "Handover Completed",
      message: "The item was returned. Both associated reports are now resolved.", itemId: item.id, read: false, createdAt: now,
    })));
    return { ok: true as const };
  });
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ ok: true, status: "RETURNED" });
});
```

## `src/routes/auth.ts` (full source snapshot; 173 lines)

```ts
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { Hono, type Context } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { z } from "zod";
import { config, IS_PRODUCTION } from "../config";
import { db } from "../db";
import { items, notifications, users } from "../db/schema";
import { clearSessionCookie, getSessionUser, setSessionCookie } from "../services/auth";
import { takeAuthSlot } from "../services/auth-limit";

export const authRoutes = new Hono<{ Bindings: Partial<HttpBindings> }>();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().max(254).email(),
  studentId: z.string().max(32).optional().default(""),
  password: z.string().min(12, "Use a password with at least 12 characters.").refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use a password of at most 72 UTF-8 bytes."),
});

const loginSchema = z.object({
  email: z.string().trim().max(254).email(),
  password: z.string().min(1).max(100),
});

function throttled(c: Context, retry: number) {
  c.header("Retry-After", String(retry));
  return c.json({ error: "Too many authentication requests. Try again after the indicated wait." }, 429);
}

for (const action of ["login", "register"]) {
  authRoutes.use(`/${action}`, async (c, next) => {
    if (c.req.method === "POST") {
      // Only trust the transport peer. Behind a proxy, requests share its coarse budget.
      const peer = c.env?.incoming?.socket?.remoteAddress || "shared-peer";
      const retry = await takeAuthSlot(`${action}:peer`, peer, action === "login" ? 600 : 120);
      if (retry) return throttled(c, retry);
    }
    await next();
  });
}

async function unreadCount(userId: string) {
  const [row] = await db.select({ n: count() }).from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  return row.n;
}

authRoutes.get("/me", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ user: null, unreadNotifications: 0, demoEnabled: !IS_PRODUCTION && process.env.DEMO_MODE === 'true' });

  return c.json({ user, unreadNotifications: await unreadCount(user.id), demoEnabled: !IS_PRODUCTION && process.env.DEMO_MODE === 'true' });
});

authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.find((issue) => issue.path[0] === "password")?.message || "Enter a valid email address and a name of at least two characters." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (process.env.DEMO_MODE !== 'true' && ['student@diu.edu.bd','finder@diu.edu.bd','desk@diu.edu.bd'].includes(email)) return c.json({error:'Demo accounts are disabled.'},401);
  const retry = await takeAuthSlot("register:account", email, 5);
  if (retry) return throttled(c, retry);
  if (IS_PRODUCTION && ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"].includes(email)) {
    return c.json({ error: "This address is reserved for local demonstrations." }, 400);
  }
  // @diu.edu.bd is an institutional preference, not a signup or role requirement.
  // Only an explicit operator-configured domain restricts registration.
  if (config.allowedEmailDomain && !email.endsWith(`@${config.allowedEmailDomain}`)) {
    return c.json({ error: `Please use your @${config.allowedEmailDomain} email address.` }, 400);
  }

  const existing = await db.select().from(users).where(eq(users.email, email));
  if (existing.length > 0) {
    return c.json({ error: "An account with this email already exists." }, 409);
  }

  const id = `usr-${crypto.randomUUID()}`;
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  await db.insert(users).values({
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    passwordHash,
    role: "student",
    createdAt: Date.now(),
  });

  const sessionUser = {
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    role: "student",
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser }, 201);
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Valid email and password are required." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (process.env.DEMO_MODE !== 'true' && ['student@diu.edu.bd','finder@diu.edu.bd','desk@diu.edu.bd'].includes(email)) return c.json({error:'Demo accounts are disabled.'},401);
  const retry = await takeAuthSlot("login:account", email, 10);
  if (retry) return throttled(c, retry);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const sessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role,
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser });
});

authRoutes.post("/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/notifications", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const list = await db
    .select({ id: notifications.id, title: notifications.title, itemId: notifications.itemId, read: notifications.read,
      createdAt: notifications.createdAt, reportTitle: items.title })
    .from(notifications).leftJoin(items, eq(items.id, notifications.itemId))
    .where(eq(notifications.userId, user.id))
    .orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(20);
  // Historical notice bodies may contain pickup details. Rebuild inbox text from public facts.
  return c.json({ notifications: list.map(({ title, reportTitle, ...row }) => {
    if (/match/i.test(title)) return { ...row, title: /^Match score: \d{1,2}\/100$/.test(title) ? title : "Possible match",
      message: `Compare ${reportTitle ? `the public report "${reportTitle}"` : "the two reports"}. This ranking is not proof of ownership.` };
    const summary = /reject|not approved/i.test(title) ? "Verification Claim Rejected" : /complet|returned/i.test(title) ? "Handover Completed"
      : /approv|renew/i.test(title) ? "Pickup approved" : /code|pickup/i.test(title) ? "Pickup update"
      : /claim|review|proof/i.test(title) ? "Ownership claim to review" : "Report update";
    return { ...row, title: summary, message: "Open the related report or My Activity for current details." };
  }) });
});

authRoutes.post("/notifications/read", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const body = z.object({ ids: z.array(z.string().min(1).max(128)).min(1).max(20) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await db.update(notifications).set({ read: true })
    .where(and(eq(notifications.userId, user.id), inArray(notifications.id, body.data.ids)));
  return c.json({ ok: true, unreadNotifications: await unreadCount(user.id) });
});
```

## `src/db/schema.ts` (full source snapshot; 220 lines)

```ts
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  studentId: text("student_id").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("student"), // "student" | "staff"
  createdAt: integer("created_at").notNull(),
});

export const items = sqliteTable("items", {
  id: text("id").primaryKey(), // e.g., CF-1042
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  type: text("type").notNull(), // "LOST" | "FOUND"
  category: text("category").notNull(),
  zone: text("zone").notNull(),
  // Legacy storage retained only for additive migration/backfill compatibility.
  locationDetail: text("location_detail").notNull().default(""),
  privateLocationDetail: text("private_location_detail").notNull().default(""),
  description: text("description").notNull(),
  privateVerificationDetail: text("private_verification_detail").notNull().default(""),
  verifyPrompt: text("verify_prompt").notNull().default(""),
  custody: text("custody").notNull().default("FINDER"), // "FINDER" | "DESK"
  sensitive: integer("sensitive", { mode: "boolean" }).notNull().default(false),
  publicImageUrl: text("public_image_url"),
  privateImageUrl: text("private_image_url"),
  visualType: text("visual_type").notNull().default("generic"),
  embeddingJson: text("embedding_json"),
  step: integer("step").notNull().default(1), // 1: Reported, 2: Match Found, 3: Verification Pending, 4: Returned
  status: text("status").notNull().default("OPEN"), // "OPEN" | "CLAIMED" | "RETURNED"
  occurredAt: integer("occurred_at").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
});

// Match scans do not need either JPEG, the verification prompt, or a private answer.
export const matchColumns = {
  id: items.id, userId: items.userId, type: items.type, title: items.title, description: items.description,
  category: items.category, zone: items.zone, locationDetail: items.locationDetail, occurredAt: items.occurredAt,
  embeddingJson: items.embeddingJson, status: items.status, step: items.step, createdAt: items.createdAt,
};

export const matches = sqliteTable("matches", {
  id: text("id").primaryKey(),
  lostItemId: text("lost_item_id")
    .notNull()
    .references(() => items.id),
  foundItemId: text("found_item_id")
    .notNull()
    .references(() => items.id),
  score: integer("score").notNull(),
  reasonsJson: text("reasons_json").notNull(),
  dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const matchDismissals = sqliteTable("match_dismissals", {
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.matchId, table.userId] })]);

export const claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  itemId: text("item_id")
    .notNull()
    .references(() => items.id),
  lostItemId: text("lost_item_id").references(() => items.id),
  claimantId: text("claimant_id")
    .notNull()
    .references(() => users.id),
  proofText: text("proof_text").notNull(),
  status: text("status").notNull().default("PENDING"), // "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED"
  handoverCode: text("handover_code"),
  handoverCodeExpiresAt: integer("handover_code_expires_at"),
  handoverAttempts: integer("handover_attempts").notNull().default(0),
  reviewerNote: text("reviewer_note").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [
  uniqueIndex("claims_found_winner").on(table.itemId).where(sql`${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_lost_winner").on(table.lostItemId).where(sql`${table.lostItemId} IS NOT NULL AND ${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_active_submission").on(table.itemId, table.claimantId).where(sql`${table.status} IN ('PENDING', 'APPROVED')`),
]);

export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  itemId: text("item_id"),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  inApp: integer("in_app", { mode: "boolean" }).notNull().default(true),
  email: integer("email", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.eventType] })]);

export const notificationEvents = sqliteTable("notification_events", {
  id: text("id").primaryKey(),
  recipientId: text("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payloadJson: text("payload_json").notNull(),
  notificationId: text("notification_id"),
  createdAt: integer("created_at").notNull(),
}, (table) => [uniqueIndex("notification_events_recipient_dedupe").on(table.recipientId, table.dedupeKey)]);

export const savedSearches = sqliteTable("saved_searches", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  queryJson: text("query_json").notNull(),
  queryHash: text("query_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("saved_searches_user_hash").on(table.userId, table.queryHash)]);

export const watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("watchlists_user_item").on(table.userId, table.itemId)]);

export const auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => users.id),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  previousState: text("previous_state"),
  nextState: text("next_state"),
  metadataJson: text("metadata_json").notNull().default("{}"),
  requestId: text("request_id"),
  createdAt: integer("created_at").notNull(),
});

export const custodyRecords = sqliteTable("custody_records", {
  itemId: text("item_id").primaryKey().references(() => items.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("REPORTER_HELD"),
  deskLocation: text("desk_location").notNull().default(""),
  assignedStaffId: text("assigned_staff_id").references(() => users.id),
  version: integer("version").notNull().default(0),
  requestedAt: integer("requested_at"),
  receivedAt: integer("received_at"),
  readyAt: integer("ready_at"),
  releasedAt: integer("released_at"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const custodyEvents = sqliteTable("custody_events", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => users.id),
  previousState: text("previous_state").notNull(),
  nextState: text("next_state").notNull(),
  deskLocation: text("desk_location").notNull().default(""),
  note: text("note").notNull().default(""),
  idempotencyKey: text("idempotency_key").notNull(),
  createdAt: integer("created_at").notNull(),
}, (table) => [uniqueIndex("custody_events_item_idempotency").on(table.itemId, table.idempotencyKey)]);

export const scheduledJobs = sqliteTable("scheduled_jobs", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payloadJson: text("payload_json").notNull().default("{}"),
  status: text("status").notNull().default("PENDING"),
  runAt: integer("run_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  leaseUntil: integer("lease_until"),
  workerId: text("worker_id"),
  lastError: text("last_error"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("scheduled_jobs_dedupe").on(table.kind, table.dedupeKey)]);

export const imageIndexes = sqliteTable("image_indexes", {
  itemId: text("item_id").primaryKey().references(() => items.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull(),
  fingerprint: text("fingerprint"),
  vectorJson: text("vector_json"),
  error: text("error"),
  updatedAt: integer("updated_at").notNull(),
});

export type User = typeof users.$inferSelect;
export type Item = typeof items.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type Claim = typeof claims.$inferSelect;
export type NotificationEvent = typeof notificationEvents.$inferSelect;
export type SavedSearch = typeof savedSearches.$inferSelect;
export type Watchlist = typeof watchlists.$inferSelect;
export type AuditEvent = typeof auditEvents.$inferSelect;
export type CustodyRecord = typeof custodyRecords.$inferSelect;
export type CustodyEvent = typeof custodyEvents.$inferSelect;
export type ScheduledJob = typeof scheduledJobs.$inferSelect;
export type ImageIndex = typeof imageIndexes.$inferSelect;
```

## `src/app.ts` (full source snapshot; 104 lines)

```ts
import fs from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { config, IS_PRODUCTION } from "./config";
import { ensureDbReady } from "./db/init";
import { client } from "./db";
import { getEmbeddingProvider } from "./ai/provider";
import { authRoutes } from "./routes/auth";
import { itemRoutes } from "./routes/items";
import { claimRoutes } from "./routes/claims";
import { notificationRoutes } from "./routes/notifications";
import { watchlistRoutes } from "./routes/watchlists";
import { isMailEnabled } from "./services/email";

import { networkRoutes } from './network/routes';
import { ZodError } from 'zod';
const app = new Hono();

app.onError((error, c) => {
  if (error instanceof ZodError) return c.json({error:'Check the form fields and try again.'},400);
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = (error as Error & { cause?: { code?: string; extendedCode?: string } }).cause;
  const code = cause?.code || (error as Error & { code?: string }).code;
  const extendedCode = cause?.extendedCode || (error as Error & { extendedCode?: string }).extendedCode;
  if (code === "SQLITE_BUSY" || code === "TRANSACTION_ACTIVE" || extendedCode === "SQLITE_CONSTRAINT_UNIQUE") {
    return c.json({ error: "Another update conflicts with this request. Refresh and try again." }, 409);
  }
  console.error("API request failed:", error.name, code || "INTERNAL_ERROR");
  return c.json({ error: "The request could not be completed. Please try again." }, 500);
});

app.use("*", async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  if (IS_PRODUCTION) c.header("Strict-Transport-Security", "max-age=31536000");
  await next();
});

app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  if (IS_PRODUCTION && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if ((origin !== undefined && origin !== config.appUrl) || c.req.header("Sec-Fetch-Site") === "cross-site") {
      return c.json({ error: "This request must come from the application." }, 403);
    }
  }
  await next();
});
const formLimit = bodyLimit({ maxSize: config.maxPhotoBytes + 128 * 1024, onError: (c) => c.json({ error: "Report upload is too large." }, 413) });
const textLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "Request is too large." }, 413) });
app.use("/api/*", (c, next) => {
  const upload = /^multipart\/form-data\b/i.test(c.req.header("Content-Type") ?? "") && (
    (c.req.method === "POST" && /^\/api\/items\/?$/.test(c.req.path)) ||
    (c.req.method === "PATCH" && /^\/api\/items\/[^/]+$/.test(c.req.path))
  );
  if (c.req.method === 'POST' && c.req.path === '/api/network/reports') return bodyLimit({ maxSize: 8 * 1024 * 1024, onError: c => c.json({error:'Photo is too large.'},413) })(c,next);
  return (upload ? formLimit : textLimit)(c, next);
});

let checking: Promise<boolean> | undefined;
app.get("/api/health", async (c) => {
  // Coalesce probes so a stalled upstream cannot accumulate new DB queries.
  checking ??= ensureDbReady().then(() => client.execute("SELECT 1")).then(() => true, () => false).finally(() => { checking = undefined; });
  let timer: NodeJS.Timeout | undefined;
  try {
    const ready = await Promise.race([checking, new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), IS_PRODUCTION ? 15000 : 60000); })]);
    if (!ready) return c.json({ ok: false }, 503);
    return c.json({ ok: true, aiProvider: getEmbeddingProvider().name, mail: isMailEnabled() ? "ready" : "disabled", maxPhotoBytes: config.maxPhotoBytes, timestamp: new Date().toISOString() });
  } finally { clearTimeout(timer); }
});

// Ensure SQLite/libSQL tables & seed data are initialized before any API request
app.use("/api/*", async (_c, next) => {
  await ensureDbReady();
  await next();
});

// A staged or retired file can still exist on disk; only a committed public reference publishes it.
app.get("/api/uploads/public/:filename", async (c) => {
  const filename = c.req.param("filename");
  if (filename !== path.basename(filename) || !filename.endsWith(".jpg")) return c.notFound();
  const fullPath = path.resolve("uploads/public", filename);
  if (!fs.existsSync(fullPath)) return c.notFound();
  const { rows } = await client.execute("SELECT 1 FROM items WHERE public_image_url = ? LIMIT 1", [`/api/uploads/public/${filename}`]);
  if (!rows.length) return c.notFound();
  try {
    return c.body(fs.readFileSync(fullPath), 200, { "Content-Type": "image/jpeg" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return c.notFound();
    throw error;
  }
});

app.route('/api/network', networkRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/items", itemRoutes);
app.route("/api/claims", claimRoutes);
app.route("/api/notifications", notificationRoutes);
app.route("/api/watchlists", watchlistRoutes);

export default app;
```

