import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { MatchableItem, MatchResult } from "../src/ai/matcher";

const LANGUAGES = ["English", "Bangla", "Banglish"] as const;
const SPLITS = ["development", "holdout"] as const;
const FAMILIES = ["Wallet", "ID Card", "Keys", "Electronics", "Backpack"] as const;
const PUBLIC_FIELDS = ["title", "description", "category", "zone", "locationDetail", "occurredAt"] as const;
const LOCAL_MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
const FROZEN_SHA256 = "0f78aa6421da46a8a0d3135ad3dc6f8a1d2333f1e73e8c3f6e9f0b1d753d1029";

type Language = typeof LANGUAGES[number];
type Split = typeof SPLITS[number];
type PublicItem = Pick<MatchableItem, typeof PUBLIC_FIELDS[number]>;
interface FoundRecord extends PublicItem { id: string; type: "FOUND"; status: "OPEN" }
interface QueryRecord extends PublicItem { id: string; language: Language }
interface PhysicalCase {
  id: string;
  family: string;
  split: Split;
  relevantFoundIds: string[];
  queries: QueryRecord[];
}
interface Dataset { schemaVersion: number; synthetic: boolean; notes: string[]; found: FoundRecord[]; cases: PhysicalCase[] }
interface MetricRow extends ReturnType<typeof rankingMetrics> {
  savedCandidates55: number;
  previewCandidates42: number;
  relevantEligible55: number;
  relevantEligible42: number;
}
type RankedCandidate = MatchResult & { foundId: string; rank: number };
interface QueryResult extends MetricRow {
  queryId: string;
  caseId: string;
  family: PhysicalCase["family"];
  split: Split;
  language: Language;
  relevantFoundIds: string[];
  relevantRanks: { foundId: string; score: number; rankInPool: number; rankAt55: number | null; hitAt5: boolean }[];
  savedTop5: RankedCandidate[];
  falseCandidates55: RankedCandidate[];
  falseCandidates42: RankedCandidate[];
  correctFirst55: boolean | null;
  draftTop3: { foundId: string; score: number }[];
  draftHitAt3: boolean | null;
  alertFoundId: string | null;
  alertOutcome: "correct-positive" | "wrong-positive" | "missed-positive" | "alert-on-absent" | "silent-absent";
}

export function rankingMetrics(predictedIds: readonly string[], relevantFoundIds: readonly string[]) {
  const top5 = [...new Set(predictedIds)].slice(0, 5);
  const gold = new Set(relevantFoundIds);
  const hitsAt5 = top5.filter((id) => gold.has(id)).length;
  return {
    hitsAt5,
    relevantCount: gold.size,
    returnedAt5: top5.length,
    precisionAt5: gold.size ? hitsAt5 / 5 : null,
    recallAt5: gold.size ? hitsAt5 / gold.size : null,
  };
}

export function aggregateMetrics(rows: readonly MetricRow[]) {
  const positive = rows.filter((row) => row.relevantCount > 0);
  const noMatch = rows.filter((row) => row.relevantCount === 0);
  const sum = (group: readonly MetricRow[], field: keyof MetricRow) =>
    group.reduce((total, row) => total + (row[field] ?? 0), 0);
  const fp55 = noMatch.filter((row) => row.savedCandidates55 > 0).length;
  const fp42 = noMatch.filter((row) => row.previewCandidates42 > 0).length;
  return {
    queries: rows.length,
    positiveQueries: positive.length,
    noMatchQueries: noMatch.length,
    relevantCount: sum(positive, "relevantCount"),
    hitsAt5: sum(positive, "hitsAt5"),
    returnedAt5: sum(positive, "returnedAt5"),
    precisionSlotsAt5: positive.length * 5,
    precisionAt5: positive.length ? sum(positive, "hitsAt5") / (positive.length * 5) : null,
    recallAt5: positive.length ? sum(positive, "recallAt5") / positive.length : null,
    positiveAbstentions55: positive.filter((row) => row.savedCandidates55 === 0).length,
    savedCandidates55: sum(rows, "savedCandidates55"),
    previewCandidates42: sum(rows, "previewCandidates42"),
    falseCandidates55: sum(rows, "savedCandidates55") - sum(rows, "relevantEligible55"),
    falseCandidates42: sum(rows, "previewCandidates42") - sum(rows, "relevantEligible42"),
    noMatchFalsePositiveQueries55: fp55,
    noMatchFalsePositiveQueries42: fp42,
    noMatchFalseCandidates55: sum(noMatch, "savedCandidates55"),
    noMatchFalseCandidates42: sum(noMatch, "previewCandidates42"),
    noMatchFpr55: noMatch.length ? fp55 / noMatch.length : null,
    noMatchFpr42: noMatch.length ? fp42 / noMatch.length : null,
  };
}

function summarize(rows: readonly QueryResult[]) {
  const legacy = aggregateMetrics(rows);
  const rate = (count: number, denominator: number) => denominator ? count / denominator : null;
  const count = (outcome: QueryResult["alertOutcome"]) => rows.filter((row) => row.alertOutcome === outcome).length;
  const correctPositive = count("correct-positive"), wrongPositive = count("wrong-positive"), missedPositive = count("missed-positive");
  const onAbsent = count("alert-on-absent"), silentAbsent = count("silent-absent");
  const correctFirst55 = rows.filter((row) => row.correctFirst55).length;
  const draftTop3Hits = rows.filter((row) => row.draftHitAt3).length;
  return { ...legacy, decisions: {
    correctFirst55, correctFirst55Rate: rate(correctFirst55, legacy.positiveQueries),
    draftTop3Hits, draftTop3HitRate: rate(draftTop3Hits, legacy.positiveQueries),
    wrongSavedPerReport: rate(legacy.falseCandidates55, rows.length),
    alerts: { correctPositive, wrongPositive, missedPositive, onAbsent, silentAbsent, positivesWithoutCorrectAlert: wrongPositive + missedPositive,
      precision: rate(correctPositive, correctPositive + wrongPositive + onAbsent), positiveRecall: rate(correctPositive, legacy.positiveQueries),
      absentAlertRate: rate(onAbsent, legacy.noMatchQueries) },
  } };
}

export function projectPublicItem(item: PublicItem): PublicItem {
  const { title, description, category, zone, locationDetail, occurredAt } = item;
  return { title, description, category, zone, locationDetail, occurredAt };
}

export function inspectEmbedding(vector: unknown, expectedDimensions = 384) {
  const dimensions = Array.isArray(vector) ? vector.length : null;
  if (vector == null) return { dimensions, norm: null, issue: "missing" };
  if (!Array.isArray(vector) || !vector.length || !vector.every((value) => typeof value === "number" && Number.isFinite(value))) {
    return { dimensions, norm: null, issue: "invalid" };
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  const issue = !Number.isFinite(norm) ? "invalid"
    : norm === 0 ? "zero"
    : dimensions !== expectedDimensions ? "dimension-mismatch"
    : Math.abs(norm - 1) > 0.001 ? "norm-incompatible"
    : null;
  return { dimensions, norm: Number.isFinite(norm) ? norm : null, issue };
}

export function validateDataset(dataset: Dataset, kind: "frozen" | "challenge" = "frozen"): void {
  const frozen = kind === "frozen";
  const keys = (obj: object, allowed: readonly string[]) => {
    assert.ok(Object.keys(obj).length === allowed.length && allowed.every((k) => Object.hasOwn(obj, k)), "Missing or unexpected/private field");
  };
  keys(dataset, ["schemaVersion", "synthetic", "notes", "found", "cases"]);
  assert.equal(dataset.schemaVersion, 1);
  assert.equal(dataset.synthetic, true);
  assert.ok(Array.isArray(dataset.notes) && dataset.notes.every((note) => typeof note === "string"));
  assert.ok(Array.isArray(dataset.found) && Array.isArray(dataset.cases));
  const ids = new Set<string>();
  const uniqueId = (id: string) => {
    assert.ok(typeof id === "string" && id.trim() && !ids.has(id), "Record and case IDs must be unique nonblank strings");
    ids.add(id);
  };
  const goldIds = new Set<string>();
  const foundById = new Map(dataset.found.map((item) => [item.id, item]));
  function publicRecord(item: FoundRecord | QueryRecord, fields: string[]) {
    keys(item, ["id", ...PUBLIC_FIELDS, ...fields]);
    uniqueId(item.id);
    for (const field of PUBLIC_FIELDS) {
      if (field === "occurredAt") {
        assert.ok(Number.isSafeInteger(item.occurredAt) && Number.isFinite(new Date(item.occurredAt!).getTime()) && (!frozen || item.occurredAt! > 0), "Invalid occurredAt");
      } else assert.ok(typeof item[field] === "string" && (!frozen || item[field]!.trim()), `Invalid public ${field}`);
    }
    if (frozen) assert.ok(FAMILIES.some((family) => family === item.category), "Unexpected category");
  }
  for (const found of dataset.found) {
    publicRecord(found, ["type", "status"]);
    assert.equal(found.type, "FOUND");
    assert.equal(found.status, "OPEN", "The evaluation pool contains only open FOUND reports");
  }
  for (const entry of dataset.cases) {
    keys(entry, ["id", "family", "split", "relevantFoundIds", "queries"]);
    uniqueId(entry.id);
    assert.ok(typeof entry.family === "string" && entry.family.trim());
    assert.ok(SPLITS.includes(entry.split));
    assert.ok(Array.isArray(entry.queries) && entry.queries.length > 0);
    assert.ok(Array.isArray(entry.relevantFoundIds) && new Set(entry.relevantFoundIds).size === entry.relevantFoundIds.length);
    for (const id of entry.relevantFoundIds) {
      assert.ok(foundById.has(id), "Gold must refer to a FOUND candidate");
      if (frozen) {
        assert.equal(foundById.get(id)!.category, entry.family);
        assert.ok(!goldIds.has(id), "Different physical cases cannot share a gold item");
      }
      goldIds.add(id);
    }
    if (frozen) {
      assert.ok(FAMILIES.some((family) => family === entry.family));
      assert.ok(entry.relevantFoundIds.length <= 1);
      assert.equal(entry.queries.length, entry.relevantFoundIds.length ? 3 : 1);
      assert.equal(new Set(entry.queries.map((q) => q.language)).size, entry.queries.length, "Translations must have distinct language labels");
    }
    for (const query of entry.queries) {
      publicRecord(query, ["language"]);
      assert.ok(LANGUAGES.includes(query.language));
      if (frozen) assert.equal(query.category, entry.family);
    }
  }
  if (!frozen) return;
  assert.equal(dataset.found.length, 25, "Expected 25 FOUND candidates");
  assert.equal(dataset.cases.length, 20, "Expected ten positive and ten no-match physical cases");
  assert.equal(goldIds.size, 10, "Expected ten true FOUND records and fifteen distractors");
  assert.equal(dataset.cases.flatMap((entry) => entry.queries).length, 40);
  for (const family of FAMILIES) {
    for (const split of SPLITS) {
      const group = dataset.cases.filter((entry) => entry.family === family && entry.split === split);
      assert.equal(group.length, 2, `${family}/${split} needs one positive and one no-match case`);
      assert.equal(group.filter((entry) => entry.relevantFoundIds.length === 1).length, 1);
      assert.equal(group.filter((entry) => entry.relevantFoundIds.length === 0).length, 1);
    }
  }
}

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

async function main() {
  const { values } = parseArgs({
    options: { provider: { type: "string" }, out: { type: "string" }, split: { type: "string", default: "all" }, challenge: { type: "string" } },
    strict: true, allowPositionals: false,
  });
  assert.ok(values.provider === "lexical" || values.provider === "local", "Use --provider lexical|local");
  assert.ok(values.out, "--out <path> is required");
  assert.ok(values.split === "all" || values.split === "development" || values.split === "holdout", "Invalid --split");
  const requestedProvider = values.provider;
  const out = resolve(values.out);
  assert.ok((await stat(dirname(out))).isDirectory(), "Output parent must already exist");
  const datasetKind = values.challenge === undefined ? "frozen" : "challenge";
  if (values.challenge !== undefined) assert.ok(values.challenge.trim() && !/^(?:[a-z]+:\/\/|\\\\|\/\/)/i.test(values.challenge), "--challenge requires a local synthetic JSON file");
  const datasetPath = values.challenge ? resolve(values.challenge) : fileURLToPath(new URL("../tests/fixtures/matching-eval.json", import.meta.url));
  const datasetBytes = await readFile(datasetPath);
  const datasetSha256 = sha256(datasetBytes);
  if (datasetKind === "frozen") assert.equal(datasetSha256, FROZEN_SHA256, "Unexpected frozen dataset fingerprint");
  const dataset: Dataset = JSON.parse(datasetBytes.toString("utf8"));
  const sourcePaths = ["src/ai/matcher.ts", "src/ai/provider.ts", "src/ai/banglish.ts", "src/config.ts", "scripts/eval-matching.ts"];
  const sourceSha256: Record<string, string> = {};
  for (const path of sourcePaths) sourceSha256[path] = sha256(await readFile(new URL(`../${path}`, import.meta.url)));

  // Configuration must not read a real dotenv file or select a cloud provider.
  process.env.AI_PROVIDER = requestedProvider;
  process.env.DOTENV_CONFIG_PATH = join(tmpdir(), `campusfind-eval-${randomUUID()}`, "nonexistent-dotenv");
  delete process.env.DOTENV_CONFIG_DEBUG;
  process.env.DOTENV_CONFIG_QUIET = "true";
  for (const key of ["GEMINI_API_KEY", "OPENAI_API_KEY", "GOOGLE_API_KEY", "HF_TOKEN", "HUGGING_FACE_HUB_TOKEN"]) {
    process.env[key] = "";
  }
  let transformersVersion: string | null = null;
  if (requestedProvider === "local") {
    const { env } = await import("@huggingface/transformers");
    env.allowRemoteModels = false;
    transformersVersion = JSON.parse(await readFile(new URL("../node_modules/@huggingface/transformers/package.json", import.meta.url), "utf8")).version;
  }
  const { getEmbedding } = await import("../src/ai/matcher");
  const { config } = await import("../src/config");
  const { getEmbeddingProvider } = await import("../src/ai/provider");
  const configuredProvider = getEmbeddingProvider().name;
  assert.equal(config.aiProvider, requestedProvider, "Provider configuration was imported too early");
  assert.equal(configuredProvider, requestedProvider === "local" ? "local-onnx" : "lexical-crosslingual");

  const { counts, inference, metrics, perQuery } = await evaluateDataset(dataset, values.split, requestedProvider, getEmbedding, datasetKind);
  for (const path of sourcePaths) {
    assert.equal(sha256(await readFile(new URL(`../${path}`, import.meta.url))), sourceSha256[path], "Scoring code changed during evaluation; discard this run");
  }
  assert.equal(sha256(await readFile(datasetPath)), datasetSha256, "Dataset changed during evaluation; discard this run");
  const report = {
    schemaVersion: 1, recordedAt: new Date().toISOString(), syntheticBenchmark: true,
    limitation: "Offline estimates on synthetic public reports, not live campus accuracy or observed alerts. Translations of the same physical case are correlated.",
    datasetKind, datasetPath, datasetSha256, sourceSha256,
    requestedProvider, configuredProvider, configuredModel: requestedProvider === "local" ? LOCAL_MODEL : null,
    modelConfigurationEvidence: requestedProvider === "local" ? "Hardcoded feature-extraction pipeline in fingerprinted src/ai/provider.ts; q8, mean pooling, normalize=true" : "No embedding model",
    effectiveScoring: metrics ? requestedProvider === "local" ? "local-onnx-plus-lexical" : "lexical" : "not-run",
    runtime: { node: process.version, transformers: transformersVersion }, split: values.split,
    protocol: {
      matchingFields: PUBLIC_FIELDS, labelsExcludedFromInferenceAndScoring: true,
      candidatePool: `All ${counts.found} open FOUND reports, shared across splits; no gold/category/zone prefilter`,
      splitUnit: "Physical case, including all its queries", savedThreshold: 55, previewThreshold: 42, k: 5, tieBreak: "Stable original FOUND corpus order",
      precisionAt5: "Relevant IDs in saved top five / 5; unused slots count as nonrelevant",
      recallAt5: "Relevant IDs in saved top five / number of relevant IDs",
      positiveAggregation: "Macro average over positive queries only; empty-gold queries have null ranking metrics",
      noMatchFpr: "No-gold queries with any candidate at or above threshold / all no-gold queries",
      previewScope: "Legacy threshold-42 diagnostic on complete public reports; draftTop3 is a separate title-only simulation",
      precisionAt5Ceiling: datasetKind === "frozen" ? 0.2 : null,
      correctFirst55: "Relevant first published suggestion / all positive reports, including abstentions",
      draftTop3: "Title only, fresh separate encoding, empty description/category/zone/location, unknown time; >=42 then stable top three. Hit rate over all positive reports.",
      wrongSavedPerReport: "All irrelevant saved suggestions (not just top five) / all evaluated reports",
      alertScope: "Offline selection on all candidates, including below 55; assumes different owners and actionable open reports. No notification or email was sent.",
      missedPositive: "No alert on a positive report; positivesWithoutCorrectAlert also includes wrong alerts on positives",
    },
    counts, inference: { ...inference, remoteModelDownloadsAllowed: false, cloudKeysCleared: true }, metrics, perQuery,
  };
  await writeFile(out, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
  console.log(`Offline synthetic estimates (${datasetKind}); not campus observations. Dataset SHA256: ${datasetSha256}`);
  console.log(`Provider: ${configuredProvider}; model: ${report.configuredModel ?? "none"}; scoring: ${report.effectiveScoring}`);
  console.log(`Inference: ${inference.status}; full ${inference.validVectors}/${inference.embeddingCalls}, title-only ${inference.titleOnly.validVectors}/${inference.titleOnly.embeddingCalls} valid vectors`);
  if (metrics) {
    console.log("Slice | queries | P@5 | R@5 | FP55/absent | FP42/absent | correct first/positive | draft hit/positive | wrong saved/report | alerts: correct/wrong/missed positive/on absent");
    const slices = [["all", metrics.all], ...Object.entries(metrics.bySplit), ...Object.entries(metrics.byLanguage),
      ...SPLITS.flatMap((split) => LANGUAGES.map((language) => [`${split}/${language}`, metrics.bySplitAndLanguage[split][language]] as const))] as const;
    for (const [label, m] of slices) {
      const d = m.decisions, a = d.alerts;
      console.log(`${label} | ${m.queries} | ${m.precisionAt5?.toFixed(4) ?? "n/a"} | ${m.recallAt5?.toFixed(4) ?? "n/a"} | ${m.noMatchFalsePositiveQueries55}/${m.noMatchQueries} | ${m.noMatchFalsePositiveQueries42}/${m.noMatchQueries} | ${d.correctFirst55}/${m.positiveQueries} | ${d.draftTop3Hits}/${m.positiveQueries} | ${d.wrongSavedPerReport?.toFixed(4) ?? "n/a"} | ${a.correctPositive}/${a.wrongPositive}/${a.missedPositive}/${a.onAbsent}`);
    }
  } else {
    console.error("Inference checks failed; no scores or fallback metrics recorded. See inference.failures and inference.titleOnly.failures.");
    process.exitCode = 1;
  }
  console.log(`Output: ${out}`);
}

export async function evaluateDataset(dataset: Dataset, split: Split | "all", provider: "local" | "lexical", embed: (text: string) => Promise<number[] | null>, kind: "frozen" | "challenge" = "challenge") {
  validateDataset(dataset, kind);
  // Import only after the CLI has disabled cloud providers and remote model downloads.
  const { buildItemText, computeMatch, PUBLISHED_MATCH_SCORE, selectAlertCandidate } = await import("../src/ai/matcher");
  const queries = dataset.cases.filter((c) => split === "all" || c.split === split)
    .flatMap((physicalCase) => physicalCase.queries.map((query) => ({ physicalCase, query })));
  async function prepare(records: { id: string; item: PublicItem }[]) {
    const items = new Map<string, MatchableItem>();
    const failures: { recordId: string; issue: string }[] = [];
    const inspections: ReturnType<typeof inspectEmbedding>[] = [];
    const texts: string[] = [], digest = createHash("sha256"), started = performance.now();
    for (const { id, item } of records) {
      const text = buildItemText(item);
      texts.push(text);
      let vector: number[] | null = null, threw = false;
      try { vector = await embed(text); } catch { threw = true; }
      const inspection = inspectEmbedding(vector);
      inspections.push(inspection);
      digest.update(`${JSON.stringify(vector)}\n`);
      if (threw || (provider === "local" ? inspection.issue !== null : inspection.issue !== "missing")) {
        failures.push({ recordId: id, issue: threw ? "provider-error" : inspection.issue ?? "unexpected-lexical-vector" });
      }
      items.set(id, { ...item, embedding: inspection.issue ? null : vector });
    }
    const norms = inspections.flatMap((v) => v.norm === null ? [] : [v.norm]);
    return { items, audit: { embeddingCalls: records.length, validVectors: inspections.filter((v) => !v.issue).length,
      missingVectors: inspections.filter((v) => v.issue === "missing").length,
      invalidVectors: inspections.filter((v) => v.issue && v.issue !== "missing").length,
      dimensions: [...new Set(inspections.flatMap((v) => v.dimensions === null ? [] : [v.dimensions]))],
      minimumNorm: norms.length ? Math.min(...norms) : null, maximumNorm: norms.length ? Math.max(...norms) : null,
      embeddingMilliseconds: Math.round(performance.now() - started), inputTextSha256: sha256(JSON.stringify(texts)), vectorSha256: digest.digest("hex"), failures } };
  }
  const full = await prepare([...dataset.found, ...queries.map(({ query }) => query)].map((record) => ({ id: record.id, item: projectPublicItem(record) })));
  const draft = await prepare(queries.filter(({ query }) => query.title.trim()).map(({ query }) => ({ id: query.id,
    item: { title: query.title.trim(), description: "", category: "", zone: "", locationDetail: "", occurredAt: 0 } })));
  const inferencePassed = full.audit.failures.length === 0 && draft.audit.failures.length === 0 && (provider !== "local" || full.audit.validVectors > 0);
  const validFoundVectors = dataset.found.filter((f) => full.items.get(f.id)!.embedding).length;
  const inference = { ...full.audit, expectedDimensions: provider === "local" ? 384 : null, normTolerance: 0.001,
    validFoundVectors, validLostVectors: full.audit.validVectors - validFoundVectors,
    titleOnly: { ...draft.audit, skippedBlankTitles: queries.length - draft.items.size },
    status: !inferencePassed ? "failed-no-scoring" : provider === "local" ? "real-local-inference-passed" : "lexical-no-embeddings-by-design" };
  function rank(query: MatchableItem) {
    // Both query views see exactly the same complete FOUND pool. Stable ties retain corpus order.
    return dataset.found.map(({ id }) => {
      const result = computeMatch(query, full.items.get(id)!);
      assert.ok(Number.isFinite(result.score) && result.score >= 0 && result.score <= 100, "Invalid match score");
      return { foundId: id, ...result };
    }).sort((a, b) => b.score - a.score).map((candidate, i) => ({ ...candidate, rank: i + 1 }));
  }
  const perQuery: QueryResult[] = [];
  if (inferencePassed) {
    for (const { physicalCase, query } of queries) {
      const ranked = rank(full.items.get(query.id)!);
      const alert = selectAlertCandidate(ranked);
      const saved = ranked.filter((candidate) => candidate.score >= PUBLISHED_MATCH_SCORE);
      const preview = ranked.filter((candidate) => candidate.score >= 42);
      const titleOnly = draft.items.get(query.id);
      const draftTop3 = titleOnly ? rank(titleOnly).filter((c) => c.score >= 42).slice(0, 3).map(({ foundId, score }) => ({ foundId, score })) : [];
      const gold = new Set(physicalCase.relevantFoundIds);
      perQuery.push({
        queryId: query.id, caseId: physicalCase.id, family: physicalCase.family,
        split: physicalCase.split, language: query.language, relevantFoundIds: physicalCase.relevantFoundIds,
        ...rankingMetrics(saved.map((candidate) => candidate.foundId), physicalCase.relevantFoundIds),
        savedCandidates55: saved.length, previewCandidates42: preview.length,
        relevantEligible55: saved.filter((candidate) => gold.has(candidate.foundId)).length,
        relevantEligible42: preview.filter((candidate) => gold.has(candidate.foundId)).length,
        relevantRanks: physicalCase.relevantFoundIds.map((foundId) => {
          const candidate = ranked.find((entry) => entry.foundId === foundId)!;
          const savedIndex = saved.findIndex((entry) => entry.foundId === foundId);
          return { foundId, score: candidate.score, rankInPool: candidate.rank,
            rankAt55: savedIndex < 0 ? null : savedIndex + 1, hitAt5: savedIndex >= 0 && savedIndex < 5 };
        }),
        savedTop5: saved.slice(0, 5),
        falseCandidates55: saved.filter((candidate) => !gold.has(candidate.foundId)),
        falseCandidates42: preview.filter((candidate) => !gold.has(candidate.foundId)),
        correctFirst55: gold.size ? Boolean(saved[0] && gold.has(saved[0].foundId)) : null,
        draftTop3, draftHitAt3: gold.size ? draftTop3.some((c) => gold.has(c.foundId)) : null,
        alertFoundId: alert?.foundId ?? null, alertOutcome: gold.size
          ? !alert ? "missed-positive" : gold.has(alert.foundId) ? "correct-positive" : "wrong-positive"
          : alert ? "alert-on-absent" : "silent-absent",
      });
    }
  }
  const bySplit = Object.fromEntries(SPLITS.map((split) => [split, summarize(perQuery.filter((row) => row.split === split))]));
  const byLanguage = Object.fromEntries(LANGUAGES.map((language) => [language, summarize(perQuery.filter((row) => row.language === language))]));
  const bySplitAndLanguage = Object.fromEntries(SPLITS.map((split) => [split, Object.fromEntries(LANGUAGES.map((language) =>
    [language, summarize(perQuery.filter((row) => row.split === split && row.language === language))]))]));
  const positivePhysicalCases = dataset.cases.filter((entry) => entry.relevantFoundIds.length).length;
  const counts = { found: dataset.found.length, eligibleFound: dataset.found.length,
    distractors: dataset.found.length - new Set(dataset.cases.flatMap((entry) => entry.relevantFoundIds)).size,
    positivePhysicalCases, noMatchPhysicalCases: dataset.cases.length - positivePhysicalCases,
    lostQueries: dataset.cases.reduce((total, entry) => total + entry.queries.length, 0), evaluatedQueries: perQuery.length,
    candidatePairsScored: perQuery.length * dataset.found.length, draftPairsScored: inferencePassed ? draft.items.size * dataset.found.length : 0 };
  return { counts, inference, metrics: inferencePassed ? { all: summarize(perQuery), bySplit, byLanguage, bySplitAndLanguage } : null, perQuery };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error(`Evaluation failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
