import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as evaluator from "../scripts/eval-matching";
import {
  aggregateMetrics,
  inspectEmbedding,
  projectPublicItem,
  rankingMetrics,
  validateDataset,
} from "../scripts/eval-matching";

test("P@5 uses five slots, even with only one relevant result", () => {
  assert.deepEqual(rankingMetrics(["wrong-1", "gold", "wrong-2", "wrong-3", "wrong-4"], ["gold"]), {
    hitsAt5: 1, relevantCount: 1, returnedAt5: 5, precisionAt5: 0.2, recallAt5: 1,
  });
});

test("short prediction lists and abstentions do not inflate P@5", () => {
  assert.deepEqual(rankingMetrics(["gold"], ["gold"]), {
    hitsAt5: 1, relevantCount: 1, returnedAt5: 1, precisionAt5: 0.2, recallAt5: 1,
  });
  assert.deepEqual(rankingMetrics([], ["gold"]), {
    hitsAt5: 0, relevantCount: 1, returnedAt5: 0, precisionAt5: 0, recallAt5: 0,
  });
});

test("rank six is not a top-five hit and recall divides by all relevant IDs", () => {
  assert.deepEqual(rankingMetrics(["a", "b", "c", "d", "e", "gold"], ["gold"]), {
    hitsAt5: 0, relevantCount: 1, returnedAt5: 5, precisionAt5: 0, recallAt5: 0,
  });
  assert.deepEqual(rankingMetrics(["gold-1", "wrong"], ["gold-1", "gold-2"]), {
    hitsAt5: 1, relevantCount: 2, returnedAt5: 2, precisionAt5: 0.2, recallAt5: 0.5,
  });
});

test("duplicate IDs cannot create extra relevant hits", () => {
  assert.deepEqual(rankingMetrics(["gold", "gold", "wrong"], ["gold", "gold"]), {
    hitsAt5: 1, relevantCount: 1, returnedAt5: 2, precisionAt5: 0.2, recallAt5: 1,
  });
});

test("empty-gold queries have no positive-ranking metric", () => {
  assert.deepEqual(rankingMetrics(["wrong"], []), {
    hitsAt5: 0, relevantCount: 0, returnedAt5: 1, precisionAt5: null, recallAt5: null,
  });
  assert.deepEqual(rankingMetrics([], []), {
    hitsAt5: 0, relevantCount: 0, returnedAt5: 0, precisionAt5: null, recallAt5: null,
  });
});

test("positive macro metrics exclude no-gold queries; FPR counts queries, not candidates", () => {
  const summary = aggregateMetrics([
    { hitsAt5: 1, relevantCount: 2, returnedAt5: 2, precisionAt5: 0.2, recallAt5: 0.5,
      savedCandidates55: 2, previewCandidates42: 3, relevantEligible55: 1, relevantEligible42: 2 },
    { hitsAt5: 1, relevantCount: 1, returnedAt5: 1, precisionAt5: 0.2, recallAt5: 1,
      savedCandidates55: 1, previewCandidates42: 1, relevantEligible55: 1, relevantEligible42: 1 },
    { hitsAt5: 0, relevantCount: 0, returnedAt5: 4, precisionAt5: null, recallAt5: null,
      savedCandidates55: 4, previewCandidates42: 6, relevantEligible55: 0, relevantEligible42: 0 },
    { hitsAt5: 0, relevantCount: 0, returnedAt5: 0, precisionAt5: null, recallAt5: null,
      savedCandidates55: 0, previewCandidates42: 1, relevantEligible55: 0, relevantEligible42: 0 },
  ]);
  assert.deepEqual(summary, {
    queries: 4, positiveQueries: 2, noMatchQueries: 2, relevantCount: 3,
    hitsAt5: 2, returnedAt5: 3, precisionSlotsAt5: 10,
    precisionAt5: 0.2, recallAt5: 0.75, positiveAbstentions55: 0,
    savedCandidates55: 7, previewCandidates42: 11,
    falseCandidates55: 5, falseCandidates42: 8,
    noMatchFalsePositiveQueries55: 1, noMatchFalsePositiveQueries42: 2,
    noMatchFalseCandidates55: 4, noMatchFalseCandidates42: 7,
    noMatchFpr55: 0.5, noMatchFpr42: 1,
  });
});

test("empty groups report undefined rates as null, not NaN or perfect scores", () => {
  assert.deepEqual(aggregateMetrics([]), {
    queries: 0, positiveQueries: 0, noMatchQueries: 0, relevantCount: 0,
    hitsAt5: 0, returnedAt5: 0, precisionSlotsAt5: 0,
    precisionAt5: null, recallAt5: null, positiveAbstentions55: 0,
    savedCandidates55: 0, previewCandidates42: 0,
    falseCandidates55: 0, falseCandidates42: 0,
    noMatchFalsePositiveQueries55: 0, noMatchFalsePositiveQueries42: 0,
    noMatchFalseCandidates55: 0, noMatchFalseCandidates42: 0,
    noMatchFpr55: null, noMatchFpr42: null,
  });
});

test("thirty single-gold hits retain the exact 0.2 precision ceiling", () => {
  const rows = Array.from({ length: 30 }, () => ({
    hitsAt5: 1, relevantCount: 1, returnedAt5: 1, precisionAt5: 0.2, recallAt5: 1,
    savedCandidates55: 1, previewCandidates42: 1, relevantEligible55: 1, relevantEligible42: 1,
  }));
  const summary = aggregateMetrics(rows);
  assert.equal(summary.hitsAt5, 30);
  assert.equal(summary.precisionSlotsAt5, 150);
  assert.equal(summary.precisionAt5, 0.2);
  assert.equal(summary.recallAt5, 1);
});

test("matching projection strips labels, IDs, photos, proof, and supplied vectors", () => {
  const record = {
    title: "Synthetic wallet", description: "Black leather, red zipper", category: "Wallet",
    zone: "AB4", locationDetail: "Bench", occurredAt: 1794000000000,
    id: "synthetic-record", relevantFoundIds: ["synthetic-gold"], caseId: "synthetic-case",
    userId: "synthetic-user", privateVerificationDetail: "synthetic-proof",
    publicImageUrl: "synthetic-photo", privateImageUrl: "synthetic-private-photo", embedding: [1, 0],
  };
  assert.deepEqual(projectPublicItem(record), {
    title: "Synthetic wallet", description: "Black leather, red zipper", category: "Wallet",
    zone: "AB4", locationDetail: "Bench", occurredAt: 1794000000000,
  });
});

test("local inference evidence rejects missing, malformed, zero, mismatched, and unnormalized vectors", () => {
  assert.equal(inspectEmbedding([0.6, 0.8], 2).issue, null);
  for (const vector of [null, undefined, [], [0, 0], [NaN, 1], [Infinity, 0], ["bad", 1], [null, 1], [1], [1, 1]]) {
    assert.notEqual(inspectEmbedding(vector, 2).issue, null, JSON.stringify(vector));
  }
  assert.equal(inspectEmbedding([0.6, 0.8], 2).norm, 1);
});

test("fixture contains 25 FOUND records and 40 LOST queries grouped by physical case", () => {
  const dataset = JSON.parse(readFileSync(new URL("./fixtures/matching-eval.json", import.meta.url), "utf8"));
  assert.equal(dataset.found.length, 25);
  assert.equal(dataset.cases.length, 20);
  assert.equal(dataset.cases.flatMap((entry: { queries: unknown[] }) => entry.queries).length, 40);
  assert.doesNotThrow(() => validateDataset(dataset));
});

test("frozen corpus bytes retain the SHA256 recorded in the first baseline", () => {
  const bytes = readFileSync(new URL("./fixtures/matching-eval.json", import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),
    "0f78aa6421da46a8a0d3135ad3dc6f8a1d2333f1e73e8c3f6e9f0b1d753d1029");
});

test("fixture validation rejects translation leakage, missing gold, and private fields", () => {
  const dataset = JSON.parse(readFileSync(new URL("./fixtures/matching-eval.json", import.meta.url), "utf8"));
  const duplicateLanguage = structuredClone(dataset);
  duplicateLanguage.cases[0].queries[1].language = "English";
  assert.throws(() => validateDataset(duplicateLanguage));
  const missingGold = structuredClone(dataset);
  missingGold.cases[0].relevantFoundIds = ["nonexistent-synthetic-record"];
  assert.throws(() => validateDataset(missingGold));
  const privateField = structuredClone(dataset);
  privateField.found[0].privateVerificationDetail = "synthetic-proof";
  assert.throws(() => validateDataset(privateField));
  const leakedCase = structuredClone(dataset);
  leakedCase.cases[1].id = leakedCase.cases[0].id;
  assert.throws(() => validateDataset(leakedCase));
});

const unknown = { description: "", category: "", zone: "", locationDetail: "", occurredAt: 0 };
function found(id: string, title: string) {
  return { ...unknown, id, title, type: "FOUND" as const, status: "OPEN" as const };
}
function example(id: string, title: string, gold: string[]) {
  return { id, family: "Instruments", split: "development" as const, relevantFoundIds: gold,
    queries: [{ ...unknown, id: `query:${id}`, title, language: "English" as const }] };
}
function sample() {
  return { schemaVersion: 1, synthetic: true, notes: [],
    found: [found("north", "Silver pocket compass"), found("sight", "Yellow fluted sextant"), found("brass", "Yellow brass sextant")],
    cases: [example("correct", "Silver pocket compass", ["north"]), example("misdirected", "Silver pocket compass", ["brass"]),
      example("close runner", "Yellow fluted sextant", ["sight"]), example("absent", "Silver pocket compass", []), example("quiet", "Red umbrella", [])] };
}

test("challenge validation accepts independent public cases, unknown/different metadata and multiple gold IDs without relaxing the frozen protocol", () => {
  const tiny = sample();
  Object.assign(tiny.cases[0].queries[0], { zone: "South", category: "Surveying", occurredAt: 3600000 });
  Object.assign(tiny.found[0], { zone: "North", category: "Tools", occurredAt: 7200000 });
  tiny.cases[0].relevantFoundIds.push("sight");
  assert.doesNotThrow(() => validateDataset(tiny, "challenge"));
  assert.throws(() => validateDataset(tiny));
});

test("challenge validation rejects private/extra fields at every level, invalid record roles, invalid IDs and broken labels", () => {
  for (const change of [
    (d: ReturnType<typeof sample>) => Object.assign(d, { synthetic: false }),
    (d: ReturnType<typeof sample>) => Object.assign(d, { photos: [] }),
    (d: ReturnType<typeof sample>) => Object.assign(d.cases[0], { proof: "fixture" }),
    (d: ReturnType<typeof sample>) => Object.assign(d.found[0], { embedding: [1] }),
    (d: ReturnType<typeof sample>) => Object.assign(d.cases[0].queries[0], { privateVerificationDetail: "fixture" }),
    (d: ReturnType<typeof sample>) => Object.assign(d.found[0], { status: "CLAIMED" }),
    (d: ReturnType<typeof sample>) => Object.assign(d.cases[0].queries[0], { language: "other" }),
    (d: ReturnType<typeof sample>) => Object.assign(d.cases[0].queries[0], { occurredAt: "yesterday" }),
    (d: ReturnType<typeof sample>) => Object.assign(d.cases[0], { split: "unknown" }),
    (d: ReturnType<typeof sample>) => { d.cases[1].id = d.cases[0].id; },
    (d: ReturnType<typeof sample>) => { d.cases[0].queries[0].id = d.found[0].id; },
    (d: ReturnType<typeof sample>) => { d.found[0].id = "  "; },
    (d: ReturnType<typeof sample>) => { d.cases[0].relevantFoundIds = ["dangling"]; },
    (d: ReturnType<typeof sample>) => { d.cases[0].relevantFoundIds.push("north"); },
  ]) {
    const dataset = sample();
    change(dataset);
    assert.throws(() => validateDataset(dataset, "challenge"));
  }
});

test("offline decisions count false alerts on positives separately from absent alerts and missed positives", async () => {
  assert.equal(typeof evaluator.evaluateDataset, "function");
  const report = await evaluator.evaluateDataset(sample(), "all", "lexical", async () => null);
  const metrics = report.metrics!;
  assert.deepEqual(report.perQuery.map((row) => [row.alertOutcome, row.alertFoundId]), [
    ["correct-positive", "north"], ["wrong-positive", "north"], ["missed-positive", null], ["alert-on-absent", "north"], ["silent-absent", null],
  ]);
  const close = report.perQuery[2];
  assert.deepEqual(close.savedTop5.map((r) => r.foundId), ["sight"]);
  assert.deepEqual(close.draftTop3.map((r) => [r.foundId, r.score]), [["sight", 57], ["brass", 50]], "a below-55 runner vetoes the alert");
  assert.equal(metrics.all.falseCandidates55, 2);
  assert.equal(metrics.all.decisions.wrongSavedPerReport, 2 / 5);
  assert.equal(metrics.all.decisions.correctFirst55, 2);
  assert.equal(metrics.all.decisions.correctFirst55Rate, 2 / 3);
  assert.equal(metrics.all.decisions.draftTop3HitRate, 2 / 3);
  assert.deepEqual(metrics.all.decisions.alerts, { correctPositive: 1, wrongPositive: 1, missedPositive: 1, onAbsent: 1,
    silentAbsent: 1, positivesWithoutCorrectAlert: 2, precision: 1 / 3, positiveRecall: 1 / 3, absentAlertRate: 1 / 2 });
  assert.deepEqual(metrics.byLanguage.English, metrics.all);
  assert.deepEqual(metrics.bySplit.development, metrics.all);
  for (const empty of [metrics.byLanguage.Bangla, metrics.bySplit.holdout]) {
    assert.equal(empty.queries, 0);
    for (const rate of [empty.decisions.correctFirst55Rate, empty.decisions.draftTop3HitRate, empty.decisions.wrongSavedPerReport,
      empty.decisions.alerts.precision, empty.decisions.alerts.positiveRecall, empty.decisions.alerts.absentAlertRate]) assert.equal(rate, null);
  }
});

const axis = (i: number) => Array.from({ length: 384 }, (_, n) => Number(n === i));

test("title-only drafts get a fresh embedding with unknown metadata, rank the entire original pool and return at most three stable ties at 42", async () => {
  assert.equal(typeof evaluator.evaluateDataset, "function");
  const meta = { category: "Tools", zone: "Studio", locationDetail: "Bench", occurredAt: 3600000 };
  const data = sample();
  data.found = [found("z", "Flute"), found("a", "Oboe"), found("b", "Lute"), found("c", "Reed"), found("good", "Ratchet")].map((f) => ({ ...f, ...meta }));
  data.cases = [example("assembly", "Parcel", ["good"])];
  Object.assign(data.cases[0].queries[0], meta, { description: "Etched latch" });
  const inputs: string[] = [];
  const report = await evaluator.evaluateDataset(data, "development", "local", async (text) => {
    inputs.push(text);
    return axis(text.startsWith("Ratchet") || text.includes("Etched latch") ? 0 : 1);
  });
  assert.deepEqual(inputs.slice(-2), ["Parcel · Etched latch · Tools · Studio · Bench", "Parcel"]);
  assert.equal(inputs.length, 7);
  assert.equal(report.inference.validFoundVectors, 5);
  assert.equal(report.inference.validLostVectors, 1);
  assert.equal(report.inference.titleOnly.validVectors, 1);
  assert.equal(report.perQuery[0].savedTop5[0].foundId, "good");
  assert.deepEqual(report.perQuery[0].draftTop3, [{ foundId: "z", score: 42 }, { foundId: "a", score: 42 }, { foundId: "b", score: 42 }]);
  assert.equal(report.metrics!.all.decisions.correctFirst55Rate, 1);
  assert.equal(report.metrics!.all.decisions.draftTop3HitRate, 0);
});

test("invalid or missing draft-only vectors withhold all neural scoring, even when every full vector is valid", async () => {
  assert.equal(typeof evaluator.evaluateDataset, "function");
  const data = sample();
  data.cases = [example("draft check", "Parcel", ["north"])];
  data.cases[0].queries[0].description = "Folded note";
  for (const [vector, issue] of [[null, "missing"], [[1], "dimension-mismatch"], [axis(0).map((n) => 2 * n), "norm-incompatible"]] as const) {
    const report = await evaluator.evaluateDataset(data, "all", "local", async (text) => text === "Parcel" ? vector && [...vector] : axis(0));
    assert.equal(report.inference.validLostVectors, 1);
    assert.equal(report.inference.titleOnly.validVectors, 0);
    assert.deepEqual(report.inference.titleOnly.failures, [{ recordId: "query:draft check", issue }]);
    assert.equal(report.inference.status, "failed-no-scoring");
    assert.equal(report.metrics, null);
    assert.deepEqual(report.perQuery, []);
  }
});

test("a blank draft title returns nothing without a model call, and unselected cases are not embedded", async () => {
  assert.equal(typeof evaluator.evaluateDataset, "function");
  const data = sample();
  data.cases = [example("blank", "", ["north"]), example("other split", "Do not embed", [])];
  data.cases[0].queries[0].description = "Silver pocket compass";
  Object.assign(data.cases[1], { split: "holdout" });
  const texts: string[] = [];
  const report = await evaluator.evaluateDataset(data, "development", "local", async (text) => { texts.push(text); return axis(0); });
  assert.ok(!texts.includes("") && !texts.includes("Do not embed"));
  assert.equal(report.inference.titleOnly.embeddingCalls, 0);
  assert.equal(report.inference.titleOnly.skippedBlankTitles, 1);
  assert.deepEqual(report.perQuery[0].draftTop3, []);
  assert.equal(report.metrics!.all.decisions.draftTop3HitRate, 0);
});

test("the evaluator rejects non-synthetic input before encoding and cannot claim local inference without any vectors", async () => {
  let calls = 0;
  const embed = async () => { calls++; return axis(0); };
  await assert.rejects(evaluator.evaluateDataset({ ...sample(), synthetic: false }, "all", "local", embed));
  const empty = await evaluator.evaluateDataset({ ...sample(), cases: [], found: [] }, "all", "local", embed);
  assert.equal(calls, 0);
  assert.equal(empty.inference.status, "failed-no-scoring");
  assert.equal(empty.metrics, null);
});

test("CLI selects a local synthetic input, labels estimates and writes exclusively to an existing parent", (t) => {
  const dir = mkdtempSync(join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "eval-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, "public.json"), out = join(dir, "report.json");
  const fixture = { ...sample(), cases: [{ ...example("not selected", "Parcel", []), split: "holdout" }] };
  writeFileSync(input, JSON.stringify(fixture), { flag: "wx" });
  const run = (target: string) => spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("../scripts/eval-matching.ts", import.meta.url)),
    "--challenge", input, "--split", "development", "--provider", "lexical", "--out", target], { encoding: "utf8", timeout: 15000 });
  const result = run(out);
  assert.equal(result.status, 0, result.stderr);
  const bytes = readFileSync(out, "utf8"), report = JSON.parse(bytes);
  assert.equal(report.datasetKind, "challenge");
  assert.equal(report.datasetSha256, createHash("sha256").update(readFileSync(input)).digest("hex"));
  assert.equal(report.counts.evaluatedQueries, 0);
  assert.equal(report.inference.titleOnly.embeddingCalls, 0);
  assert.match(report.limitation, /offline.*not live.*observed alerts/i);
  assert.equal(run(out).status, 1);
  assert.equal(readFileSync(out, "utf8"), bytes);
  assert.equal(run(join(dir, "no-parent", "new.json")).status, 1);
});

test("importing evaluation helpers does not execute the CLI or change provider environment", () => {
  const url = new URL("../scripts/eval-matching.ts", import.meta.url).href;
  const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", `
    import assert from "node:assert/strict";
    await import(${JSON.stringify(url)});
    assert.equal(process.env.AI_PROVIDER, "synthetic-import-sentinel");
    assert.equal(process.env.DOTENV_CONFIG_PATH, "synthetic-missing-dotenv");
    assert.equal(process.env.GEMINI_API_KEY, "synthetic-import-sentinel");
    assert.equal(process.env.OPENAI_API_KEY, "synthetic-import-sentinel");
    assert.equal(process.exitCode, undefined);
    console.log("import-only-ok");
  `], {
    encoding: "utf8", timeout: 10000,
    env: { ...process.env, AI_PROVIDER: "synthetic-import-sentinel", DOTENV_CONFIG_PATH: "synthetic-missing-dotenv",
      GEMINI_API_KEY: "synthetic-import-sentinel", OPENAI_API_KEY: "synthetic-import-sentinel" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "import-only-ok");
  assert.equal(result.stderr, "");
});
