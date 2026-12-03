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
  publicSubplace?: string;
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
  const haystack = `${item.title} ${item.description} ${item.zone} ${item.publicSubplace || ""} ${item.locationDetail || ""} ${item.category}`.toLowerCase();

  // Direct substring match gets top priority
  if (haystack.includes(qLower)) {
    return { score: 1.0, reason: null };
  }

  const lex = lexicalSimilarity(query, `${item.title} ${item.description} ${item.zone} ${item.publicSubplace || ""} ${item.category}`);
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
