import assert from "node:assert/strict";
import { test } from "node:test";
import os from "node:os";
import path from "node:path";
import { tokenizeNormalized, normalizeForEmbedding } from "../src/ai/banglish";

process.env.DOTENV_CONFIG_PATH = path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "missing-matcher-env");
process.env.AI_PROVIDER = "lexical";
const { buildItemText, computeMatch, describeMatch, getEmbedding, parseEmbedding, cosineSimilarity, selectAlertCandidate } = await import("../src/ai/matcher");
const { getEmbeddingProvider } = await import("../src/ai/provider");

const time = 1700000000000;
function item(title: string, description = "", embedding: number[] | null = null) {
  return { title, description, category: "Wallet", zone: "AB4", occurredAt: time, embedding };
}

test("matching concepts use word boundaries, not fragments of unrelated words", () => {
  const tokens = tokenizeNormalized("provided side colored vanilla keyboard headphones");
  for (const concept of ["id_card", "red", "blue", "keys", "phone"]) {
    assert.ok(!tokens.has(`concept:${concept}`), concept);
  }
});

test("matching tokenization retains Bangla vowel signs and combining marks", () => {
  const tokens = tokenizeNormalized("কালো মানিব্যাগ");
  assert.ok(tokens.has("কালো"));
  assert.ok(tokens.has("মানিব্যাগ"));
  assert.ok(tokens.has("concept:black"));
  assert.ok(tokens.has("concept:wallet"));
});

test("embedding preprocessing stays compatible with existing stored vectors", () => {
  assert.equal(normalizeForEmbedding("provided colored"), "provided colored [concepts: id_card, red]");
  assert.equal(normalizeForEmbedding("কালো মানিব্যাগ"), "কালো মানিব্যাগ [concepts: wallet, black]");
});

test("negated colors are not affirmative matching concepts", () => {
  for (const text of ["wallet not red", "মানিব্যাগ লাল নয়", "wallet lal noy"]) {
    assert.ok(!tokenizeNormalized(text).has("concept:red"), text);
  }
});

for (const [left, right] of [
  ["Red wallet", "Black wallet"],
  ["Red wallet", "Wallet not red"],
  ["কালো মানিব্যাগ", "মানিব্যাগ কালো নয়"],
  ["Smartphone", "Over-ear headphones"],
  ["Wall charger", "Power bank"],
  ["Casio F-91W watch", "Casio A168 watch"],
]) {
  test(`certain contradiction is excluded even with identical metadata/vectors: ${left} / ${right}`, () => {
    const result = computeMatch(item(left, "", [1, 0]), item(right, "", [1, 0]));
    assert.equal(result.score, 0);
    assert.ok(result.reasons.some((reason) => /conflict|different|incompatible|contradict/i.test(reason)));
  });
}

for (const [left, right] of [
  ["Black wallet with a red zipper", "Black wallet"],
  ["White earbuds in a black case", "White earbuds"],
  ["Multicolored backpack", "Blue and black backpack"],
  ["Wallet, color uncertain", "Brown wallet"],
  ["kalo manibag", "Black wallet"],
  ["বাদামী চামড়ার মানিব্যাগ", "Brown leather wallet"],
  ["chabi", "Keys"],
]) {
  test(`legitimate or ambiguous descriptions remain eligible: ${left} / ${right}`, () => {
    assert.ok(computeMatch(item(left), item(right)).score >= 55);
  });
}

test("metadata alone cannot create lexical fallback suggestions", () => {
  const result = computeMatch(item("Lost item", "No additional public details provided."), item("Found object", "No additional public details provided."));
  assert.equal(result.score, 0);
});

test("specific details beat generic overlap when colors belong to different parts", () => {
  const query = item("Wallet", "Black body with a red zipper");
  const matching = item("Wallet", "Black body with a red zipper");
  const swapped = item("Wallet", "Red body with a black zipper");
  const matchingResult = computeMatch(query, matching);
  const swappedResult = computeMatch(query, swapped);
  assert.ok(matchingResult.score >= 55);
  assert.ok(matchingResult.score > swappedResult.score, `${matchingResult.score} should beat ${swappedResult.score}`);
});

test("metadata cannot publish a weak same-category lookalike", () => {
  const query = item("Lost earphones", "Red wired earphones, plain with a silver jack");
  const candidate = item("Red wireless earbuds", "Both buds are in a white charging case", null);
  const result = computeMatch(query, candidate);
  assert.ok(result.score < 55, `weak lookalike scored ${result.score}`);
});

test("several shared public details can publish a full text match without metadata", () => {
  const query = {
    ...item("Lost bottle", "Dark green water bottle with a crescent sticker and grey screw-on lid"),
    category: "",
    zone: "",
    occurredAt: 0,
  };
  const candidate = {
    ...item("Forest green water bottle", "Grey screw cap and a crescent sticker"),
    category: "",
    zone: "",
    occurredAt: 0,
  };
  assert.ok(computeMatch(query, candidate).score >= 55);
});

test("cross-lingual closure and marking synonyms survive sparse metadata", () => {
  const query = {
    ...item("Lost bottle", "Dark green water bottle with a crescent sticker and grey screw-on lid"),
    category: "",
    zone: "",
    occurredAt: 0,
  };
  const candidate = {
    ...item("Forest green bottle", "A grey screw cap and a moon-like sticker are on it"),
    category: "",
    zone: "",
    occurredAt: 0,
  };
  assert.ok(computeMatch(query, candidate).score >= 55);
  assert.equal(
    computeMatch(query, { ...candidate, description: "A grey screw cap and no moon marking" }).score,
    0,
  );
});

test("different materials suppress a same-place key lookalike", () => {
  const query = item("Lost brass key", "A short key with a rubber panda");
  const candidate = item("Silver key", "A plain red tag is attached", null);
  assert.equal(computeMatch(query, candidate).score, 0);
});

test("a shared distinctive public detail can support an alert", () => {
  const query = item("Lost mouse", "Black cordless mouse with a cobalt blue scroll wheel");
  const candidate = item("Black mouse", "Bright blue scroll wheel on the mouse", null);
  assert.equal(computeMatch(query, candidate).alertEvidence, true);
});

test("cross-language part evidence can support an alert without matching sentences", () => {
  const query = item("Lost umbrella", "নীল প্যানেলের পাশে হলুদ কাপড়ের অংশ আছে");
  const candidate = item("Folded umbrella", "Mostly blue with two yellow panels");
  assert.equal(computeMatch(query, candidate).alertEvidence, true);
});

test("invalid stored or supplied embeddings fall back to lexical matching", () => {
  for (const invalid of [[], [0, 0], [NaN, 1], [Infinity, 0], ["bad", 1], [null, 0]]) {
    assert.equal(parseEmbedding({ ...item("Black wallet"), embedding: invalid as number[] }), null);
    assert.equal(parseEmbedding({ ...item("Black wallet"), embeddingJson: JSON.stringify(invalid) }), null);
    const result = computeMatch({ ...item("Black wallet"), embedding: invalid as number[] }, item("Black wallet", "", [1, 0]));
    assert.ok(Number.isFinite(result.score));
    assert.ok(result.score >= 55);
  }
  assert.deepEqual(parseEmbedding(item("Wallet", "", [1, 0])), [1, 0]);
  assert.equal(cosineSimilarity([NaN, 1], [1, 0]), 0);
});

test("provider errors and malformed vectors do not break lexical fallback", async (t) => {
  const provider = getEmbeddingProvider();
  t.mock.method(provider, "embedText", async () => { throw new Error("Synthetic unavailable provider"); });
  assert.equal(await getEmbedding("Dummy wallet"), null);
  t.mock.restoreAll();
  t.mock.method(provider, "embedText", async () => [0, NaN]);
  assert.equal(await getEmbedding("Dummy wallet"), null);
});

test("the established 58/18/14/10 weights and 72/28 text blend are unchanged", () => {
  const left = item("black leather wallet", "", [1, 0]);
  const right = item("black leather wallet", "", [0, 1]);
  assert.equal(computeMatch(left, right).score, 58);
  assert.equal(computeMatch(left, { ...right, zone: "Library" }).score, 40);
  assert.equal(computeMatch(left, { ...right, category: "Accessories" }).score, 44);
  assert.equal(computeMatch(left, { ...right, occurredAt: time - 8 * 24 * 3600 * 1000 }).score, 49);
});

test("missing metadata earns no points, with no invented time or place in reasons or embeddings", () => {
  const unknown = { ...item("Black leather wallet"), category: "", zone: " ", occurredAt: 0 };
  for (const other of [unknown, item(unknown.title)]) {
    for (const result of [computeMatch(unknown, other), computeMatch(other, unknown)]) {
      assert.deepEqual(result.breakdown, { text: 100, category: 0, zone: 0, time: 0 });
      assert.equal(result.score, 58);
      assert.doesNotMatch(result.reasons.join(" "), /same (category|zone)|apart|days/i);
    }
  }
  assert.equal(buildItemText({ ...unknown, description: "No additional public details provided.", locationDetail: "  " }), unknown.title);
  assert.doesNotMatch(computeMatch(item("Wallet"), item("Wallet")).reasons.join(" "), /1h apart/i);
});

test("unknown category is not a contradiction for the low-text dampener", () => {
  const left = { ...item("Jasper", "", [1, 0]), category: "", occurredAt: 0 };
  const right = { ...item("Onyx", "", [0.1, 1]), occurredAt: 0 };
  assert.equal(computeMatch(left, right).score, 22);
  assert.equal(computeMatch(right, left).score, 22);
  assert.equal(computeMatch({ ...left, category: "Other" }, right).score, 12);
});

test("comparison fields pair the full public originals, preserving missing values and numeric occurrence time", () => {
  const description = `No additional public details provided. That was my first note. ${"The wallet has brass stitching. ".repeat(4)}Inside: <linen> & cotton.`;
  const lost = { ...item("Folding wallet", description), occurredAt: 0, locationDetail: "  ", privateVerificationDetail: "owner-only note", privateImageUrl: "original-photo" };
  const found = { ...item("Leather wallet", "No additional public details provided."), zone: "Annex", locationDetail: "Window seat", publicImageUrl: "public-derivative" };
  const ranked = computeMatch(lost, found);
  const { evidence } = describeMatch(lost, found, ranked.reasons);
  assert.deepEqual(evidence.fields, [
    { key: "title", state: "different", lost: "Folding wallet", found: "Leather wallet" },
    { key: "description", state: "missing", lost: description, found: null },
    { key: "category", state: "shared", lost: "Wallet", found: "Wallet" },
     { key: "zone", state: "different", lost: "AB4", found: "Annex" },
     { key: "locationDetail", state: "missing", lost: null, found: "Window seat" },
     { key: "occurredAt", state: "missing", lost: null, found: time },
  ]);
  assert.deepEqual(evidence.sharedKinds, ["wallet"]);
  assert.doesNotMatch(JSON.stringify(evidence), /owner-only note|original-photo|public-derivative/);
  const otherPhoto = { ...found, publicImageUrl: null };
  assert.deepEqual(computeMatch(lost, otherPhoto), ranked, "Changing the public image does not change any scoring signal");
});

test("a vector from metadata alone cannot stand in for absent public text", () => {
  const blank = item("", "No additional public details provided.", [1, 0]);
  for (const other of [blank, item("Bag", "", [1, 0])]) {
    assert.equal(computeMatch(blank, other).score, 0);
    assert.equal(computeMatch(other, blank).score, 0);
  }
});

test("alert evidence needs distinguishing public text, not just a high score or an identical title", () => {
  for (const [left, right, expected] of [
    ["Silver pocket compass", "Silver pocket compass", true],
    ["Casio F-91W watch", "Watch F91W", true],
    ["Black leather wallet", "Black leather wallet", false],
    ["Wireless charging case", "Wireless charging case", false],
    ["Student ID card", "Student ID card", false],
    ["Lost item near the library", "Lost item near the library", false],
    ["Red wallet", "Black wallet", false],
  ] as const) {
    const a = { ...item(left, "", [1, 0]), privateVerificationDetail: "Silver heron engraving", privateImageUrl: "same-photo" };
    const b = { ...a, title: right };
    assert.equal(computeMatch(a, b).alertEvidence, expected, left);
    assert.equal(computeMatch(b, a).alertEvidence, expected, right);
  }
  assert.equal(computeMatch(item("Wallet", "Silver heron engraving on flap"), item("Purse", "Small silver heron engraving")).alertEvidence, true);
});

test("campus room labels do not turn an ordinary item title into a model-specific alert", () => {
  for (const title of ["Wallet AB12", "Watch outside room B204A"]) {
    assert.equal(computeMatch(item(title), item(title)).alertEvidence, false, title);
  }
  assert.equal(computeMatch(item("Watch model A168"), item("Casio watch model A168")).alertEvidence, true);
});

test("alert phrases cannot bridge punctuation or use handling instructions; the shortlist is unchanged", () => {
  for (const description of ["Black. Contact reception.", "Black pocket, compass", "Black\npocket compass", "Black। Pocket compass",
    "Black contact reception", "Collect from silver heron counter", "Collect from: silver heron kiosk", "Please visit silver heron stand"]) {
    const report = item("Wallet", description);
    const result = computeMatch(report, report);
    assert.ok(result.score >= 55, description);
    assert.equal(result.alertEvidence, false, description);
    assert.equal(selectAlertCandidate([result]), undefined, description);
  }
  for (const report of [item("Wallet", "Silver heron engraving. Contact reception."), item("Casio F-91W watch", "Contact reception.")]) {
    const match = computeMatch(report, report);
    assert.equal(selectAlertCandidate([match]), match);
  }
});

test("the alert selector needs a publishable, evidenced leader a full ten points clear of every alternative", () => {
  assert.equal(typeof selectAlertCandidate, "function");
  const leader = { id: "top", score: 55, alertEvidence: true };
  const runner = { id: "runner", score: 45, alertEvidence: false };
  const unsorted = Object.freeze([runner, leader, { ...runner, score: 12 }]);
  assert.equal(selectAlertCandidate(unsorted), leader);
  assert.equal(selectAlertCandidate([leader]), leader);
  for (const candidates of [[], [{ ...leader, score: 0 }], [{ ...leader, score: 54 }], [{ ...leader, alertEvidence: false }],
    [leader, { ...runner, score: 55 }], [{ ...runner, score: 46 }, leader], [leader, { ...runner, score: 80 }]]) {
    assert.equal(selectAlertCandidate(candidates), undefined);
  }
});
