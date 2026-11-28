/**
 * Cross-lingual normalization for Bangla, Banglish (romanized Bengali), and English.
 * Maps common campus lost-and-found concepts into canonical English tokens alongside
 * the original text so both neural embeddings and lexical fallback score accurately.
 */

const CONCEPT_GROUPS: Array<{ canonical: string; terms: string[] }> = [
  {
    canonical: "wallet",
    terms: ["wallet", "purse", "moneybag", "manibag", "money bag", "মানিব্যাগ", "পার্স", "ওয়ালেট"],
  },
  {
    canonical: "earbuds",
    terms: ["earbuds", "airpods", "earphone", "earphones", "headphone", "headphones", "pods", "tws", "ইয়ারবাডস", "ইয়ারফোন", "হেডফোন", "এয়ারপডস"],
  },
  {
    canonical: "id_card",
    terms: ["id card", "student id", "id", "lanyard", "আইডি", "আইডি কার্ড", "কার্ড", "পরিচয়পত্র"],
  },
  {
    canonical: "watch",
    terms: ["watch", "casio", "smartwatch", "ghori", "ghari", "ঘড়ি", "হাতঘড়ি"],
  },
  {
    canonical: "keys",
    terms: ["key", "keys", "keychain", "bike key", "chabi", "chaby", "চাবি", "বাইকের চাবি"],
  },
  {
    canonical: "powerbank",
    terms: ["powerbank", "power bank", "anker", "charger", "পাওয়ার ব্যাংক", "পাওয়ারব্যাংক", "চার্জার"],
  },
  {
    canonical: "phone",
    terms: ["phone", "mobile", "smartphone", "iphone", "samsung", "ফোন", "মোবাইল"],
  },
  {
    canonical: "laptop",
    terms: ["laptop", "macbook", "notebook", "ল্যাপটপ"],
  },
  {
    canonical: "glasses",
    terms: ["glasses", "spectacles", "sunglasses", "choshma", "chosma", "চশমা"],
  },
  {
    canonical: "bag",
    terms: ["bag", "backpack", "schoolbag", "ব্যাগ", "ব্যাকপ্যাক"],
  },
  {
    canonical: "umbrella",
    terms: ["umbrella", "chata", "chhata", "ছাতা"],
  },
  {
    canonical: "water_bottle",
    terms: ["bottle", "flask", "botol", "বোতল", "পানির বোতল"],
  },
  {
    canonical: "closure_cap",
    terms: ["cap", "lid", "screw cap", "screw-on lid", "ঢাকনা", "ক্যাপ"],
  },
  {
    canonical: "crescent_mark",
    terms: ["crescent", "moon", "moon-like", "chander", "চাঁদ", "চন্দ্র"],
  },
  {
    canonical: "black",
    terms: ["black", "kalo", "কালো", "ম্যাট ব্ল্যাক"],
  },
  {
    canonical: "brown",
    terms: ["brown", "badami", "বাদামী", "বাদামি", "খয়েরি"],
  },
  {
    canonical: "blue",
    terms: ["blue", "nil", "neel", "নীল"],
  },
  {
    canonical: "red",
    terms: ["red", "lal", "লাল"],
  },
  {
    canonical: "white",
    terms: ["white", "sada", "shada", "সাদা"],
  },
  {
    canonical: "leather",
    terms: ["leather", "chamra", "চামড়া", "চামড়ার"],
  },
  {
    canonical: "cafeteria",
    terms: ["cafeteria", "canteen", "ক্যাফেটেরিয়া", "ক্যাফেটেরিয়া", "ক্যান্টিন"],
  },
  {
    canonical: "library",
    terms: ["library", "লাইব্রেরি", "লাইব্রেরী"],
  },
  {
    canonical: "bus",
    terms: ["bus", "transport", "বাস", "ট্রান্সপোর্ট"],
  },
];

/**
 * Additional colors/attributes used only by the live matcher (never by
 * normalizeForEmbedding, so already stored vectors stay comparable).
 */
const EXTRA_MATCH_GROUPS: Array<{ canonical: string; terms: string[] }> = [
  { canonical: "green", terms: ["green", "shobuj", "sobuj", "সবুজ"] },
  { canonical: "green", terms: ["olive", "জলপাই", "অলিভ"] },
  { canonical: "green", terms: ["mint", "মিন্ট", "পুদিনা"] },
  { canonical: "green", terms: ["teal", "টিল"] },
  { canonical: "yellow", terms: ["yellow", "holud", "হলুদ"] },
  { canonical: "orange", terms: ["orange", "komola", "কমলা"] },
  { canonical: "purple", terms: ["purple", "beguni", "বেগুনি", "বেগুনী"] },
  { canonical: "purple", terms: ["lavender", "ল্যাভেন্ডার"] },
  { canonical: "blue", terms: ["navy", "নেভি"] },
  { canonical: "brown", terms: ["tan"] },
  { canonical: "grey", terms: ["grey", "gray", "ধূসর"] },
  { canonical: "silver", terms: ["silver", "rupali", "রুপালি", "রূপালি"] },
  { canonical: "gold", terms: ["gold", "sonali", "সোনালি"] },
  { canonical: "bronze", terms: ["bronze", "ব্রোঞ্জ"] },
  { canonical: "pink", terms: ["pink", "golapi", "গোলাপি"] },
  { canonical: "remote", terms: ["remote", "রিমোট"] },
  { canonical: "wired", terms: ["wired", "তারওয়ালা", "তারওয়ালা", "তারযুক্ত"] },
  { canonical: "wireless", terms: ["wireless", "তারবিহীন", "ওয়্যারলেস", "ওয়্যারলেস"] },
];

const COLOR_CONCEPTS = new Set([
  "black", "brown", "blue", "red", "white",
  "green", "yellow", "orange", "purple", "grey", "silver", "gold", "bronze", "pink",
]);

const KIND_TERMS: Array<{ kind: string; terms: string[] }> = [
  { kind: "wallet", terms: ["wallet", "purse", "moneybag", "manibag", "money bag", "মানিব্যাগ", "পার্স", "ওয়ালেট"] },
  { kind: "earbuds", terms: ["earbuds", "airpods", "earphone", "earphones", "pods", "tws", "ইয়ারবাডস", "ইয়ারফোন", "এয়ারপডস"] },
  { kind: "headphones", terms: ["headphone", "headphones", "headset", "হেডফোন"] },
  { kind: "id_card", terms: ["id card", "student id", "lanyard", "আইডি", "আইডি কার্ড", "পরিচয়পত্র"] },
  { kind: "watch", terms: ["watch", "smartwatch", "ghori", "ghari", "ঘড়ি", "হাতঘড়ি"] },
  { kind: "keys", terms: ["key", "keys", "keychain", "bike key", "chabi", "chaby", "চাবি"] },
  { kind: "powerbank", terms: ["powerbank", "power bank", "anker", "পাওয়ার ব্যাংক", "পাওয়ারব্যাংক"] },
  { kind: "charger", terms: ["charger", "চার্জার"] },
  { kind: "mouse", terms: ["mouse", "মাউস"] },
  { kind: "phone", terms: ["phone", "mobile", "smartphone", "iphone", "ফোন", "মোবাইল"] },
  { kind: "laptop", terms: ["laptop", "macbook", "notebook", "ল্যাপটপ"] },
  { kind: "glasses", terms: ["glasses", "spectacles", "sunglasses", "choshma", "chosma", "চশমা"] },
  { kind: "bag", terms: ["bag", "backpack", "schoolbag", "ব্যাগ", "ব্যাকপ্যাক"] },
  { kind: "umbrella", terms: ["umbrella", "chata", "chhata", "ছাতা"] },
  { kind: "water_bottle", terms: ["bottle", "flask", "botol", "বোতল"] },
  { kind: "remote", terms: ["remote", "রিমোট"] },
];

const AMBIGUOUS_COLOR = /(?:uncertain|unknown|unsure|multicolou?red?|multi[- ]?colou?red?|various colou?rs?|different colou?rs?|any colou?r|shade uncertain|probabl[ey]|maybe|perhaps)|(?:নিশ্চিত\s*নয়|নিশ্চিত\s*না|বহু\s*রঙ|নানা\s*রঙ)|(?:rong\s+(?:ta\s+)?nishchit\s+(?:na|noy))/iu;

const MODEL_PATTERN = /\b[A-Za-z]{1,6}-?\d{1,6}[A-Za-z]{0,4}\b/g;

export interface TextAnalysis {
  concepts: string[];
  negated: string[];
  negatedOnly: string[];
  colors: string[];
  colorAmbiguous: boolean;
  kinds: string[];
  models: string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termRegex(term: string): RegExp {
  return new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])(${escapeRegExp(term)})(?=$|[^\\p{L}\\p{M}\\p{N}])`, "giu");
}

function compileGroups(groups: Array<{ canonical: string; terms: string[] }>) {
  return groups.flatMap((group) =>
    group.terms.map((term) => ({ key: group.canonical, term, regex: termRegex(term) }))
  );
}

const COMPILED_CONCEPTS = compileGroups(CONCEPT_GROUPS)
  .filter((entry) => entry.term !== "samsung")
  .concat(compileGroups(EXTRA_MATCH_GROUPS));

const COMPILED_KINDS = KIND_TERMS.flatMap((group) =>
  group.terms.map((term) => ({ key: group.kind, regex: termRegex(term) }))
);

const ITEM_WORDS = new Set([...KIND_TERMS, ...[...CONCEPT_GROUPS, ...EXTRA_MATCH_GROUPS]
  .filter(({ canonical }) => COLOR_CONCEPTS.has(canonical) || canonical === "leather")]
  .flatMap(({ terms }) => terms.flatMap((term) => term.split(" "))));
const REPORT_WORDS = new Set(("the and but for from has have had with without this that was were not near outside inside " +
  "lost found missing please left picked campus library cafeteria room floor item object thing student anyone someone " +
  "small large plain usual common wireless charging case cover strap color colour আমার একটি একটা সাথে ছিল পাওয়া হারানো").split(" "));
const HANDLING_WORDS = new Set("contact call email message notify collect claim pickup retrieve return visit ask reach bring reception desk counter যোগাযোগ সংগ্রহ ফেরত যোগাযোগের jogajog".split(" "));

const NEGATOR_BEFORE = /(?:^|[^\p{L}\p{M}\p{N}])(?:not|no|without|never|except|isn['’]?t|wasn['’]?t|aren['’]?t)(?:\s+\S+){0,6}\s*$/iu;
const NEGATOR_AFTER = /^\s*(?:not|no|nei|nai|noy|na|নয়|নয়|নেই|নাই|নয\u09BC|ন\u09AF\u09BC)(?=$|[^\p{L}\p{M}\p{N}])/iu;

function isNegated(text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 90), start);
  const clauseBreak = Math.max(
    before.lastIndexOf(","),
    before.lastIndexOf("."),
    before.lastIndexOf(";"),
    before.lastIndexOf("\n")
  );
  const clause = before.slice(clauseBreak + 1);
  if (NEGATOR_BEFORE.test(clause)) return true;
  const after = text.slice(end, end + 24);
  return NEGATOR_AFTER.test(after);
}

function collectMatches(text: string, compiled: Array<{ key: string; regex: RegExp }>) {
  const affirmative = new Set<string>();
  const negated = new Set<string>();
  for (const entry of compiled) {
    entry.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = entry.regex.exec(text)) !== null) {
      const start = match.index + match[1].length;
      const end = start + match[2].length;
      if (isNegated(text, start, end)) negated.add(entry.key);
      else affirmative.add(entry.key);
      if (match[0].length === 0) entry.regex.lastIndex++;
    }
  }
  return { affirmative, negated };
}

export function hasBanglaScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

export function extractKinds(text: string): string[] {
  return Array.from(collectMatches(text, COMPILED_KINDS).affirmative);
}

export function analyzeText(text: string): TextAnalysis {
  const { affirmative, negated } = collectMatches(text, COMPILED_CONCEPTS);
  const models = new Set<string>();
  MODEL_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MODEL_PATTERN.exec(text)) !== null) {
    models.add(match[0].toUpperCase().replace(/[^A-Z0-9]/g, ""));
  }
  const concepts = Array.from(affirmative);
  return {
    concepts,
    negated: Array.from(negated),
    negatedOnly: Array.from(negated).filter((concept) => !affirmative.has(concept)),
    colors: concepts.filter((concept) => COLOR_CONCEPTS.has(concept)),
    colorAmbiguous: AMBIGUOUS_COLOR.test(text),
    kinds: extractKinds(text),
    models: Array.from(models).filter(Boolean),
  };
}

// Alert anchors are literal public details, not additional ranking signals. Keep fields separate:
// the end of a title and start of a description are not one corroborated phrase.
export function extractAlertAnchors(title: string, description: string, analysis: TextAnalysis): Set<string> {
  const anchors = new Set<string>();
  if (analysis.negated.length || analysis.colorAmbiguous) return anchors;
  for (const match of title.matchAll(MODEL_PATTERN)) {
    const code = match[0], prefix = title.slice(0, match.index);
    // A bare building/room number is not a model. Require a model label or letters on both sides of the digits.
    if (!/\d{2}/.test(code) || (!/[a-z]$/i.test(code) && !/\bmodel\s*[:#-]?\s*$/i.test(prefix))) continue;
    if (/(?:^|[^\p{L}\p{M}\p{N}])(?:room|building|block|gate|hall|floor|desk|zone|near|at|in|রুম|কক্ষ|ভবন|গেট)\s*[:#-]?\s*$/iu.test(prefix)) continue;
    for (const kind of analysis.kinds) anchors.add(`model:${kind}:${code.toUpperCase().replace(/-/g, "")}`);
  }
  // Punctuation breaks a phrase, but a comma/colon does not end a handling instruction.
  sentence: for (const text of `${title}\n${description}`.toLowerCase().split(/[.!?;\r\n\u0964\u0965\u2028\u2029]+/u)) {
    for (const clause of text.split(/[^\p{L}\p{M}\p{N}\p{Zs}\t]+/u)) {
      const words = clause.trim().split(/\s+/u);
      for (let i = 0; i < words.length; i++) {
        if (HANDLING_WORDS.has(words[i]) || (words[i] === "pick" && words[i + 1] === "up")) continue sentence;
        if (i < 2) continue;
        const phrase = words.slice(i - 2, i + 1);
        if (phrase.some((w) => w.length < 3 || REPORT_WORDS.has(w) || !/^[\p{L}\p{M}]+$/u.test(w))) continue;
        // One known kind/color/material plus two distinct non-vocabulary words, in the same order.
        if (new Set(phrase).size === 3 && phrase.filter((w) => ITEM_WORDS.has(w)).length === 1) anchors.add(phrase.join(" "));
      }
    }
  }
  return anchors;
}

/**
 * Legacy embedding concept extraction. Latin terms keep the original substring
 * behaviour for stored-vector compatibility; Bangla terms now require word
 * boundaries so e.g. মানিব্যাগ no longer also emits "bag".
 */
function extractEmbeddingConcepts(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const group of CONCEPT_GROUPS) {
    for (const term of group.terms) {
      const matched = hasBanglaScript(term)
        ? termRegex(term).test(lower)
        : lower.includes(term);
      if (matched) {
        found.add(group.canonical);
        break;
      }
    }
  }
  return Array.from(found);
}

export function extractConcepts(text: string): string[] {
  return analyzeText(text).concepts;
}

export function normalizeForEmbedding(text: string): string {
  const concepts = extractEmbeddingConcepts(text);
  if (concepts.length === 0) return text.trim();
  return `${text.trim()} [concepts: ${concepts.join(", ")}]`;
}

export function tokenizeNormalized(text: string, concepts = extractConcepts(text)): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);

  const tokens = new Set<string>(cleaned);
  for (const concept of concepts) {
    tokens.add(`concept:${concept}`);
  }
  return tokens;
}
