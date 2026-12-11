# CampusFind: from a lead to a return

**Pitch:** CampusFind can surface a report written in a different language. It helps the student compare the details, and leaves the ownership decision to a person. The useful demo is one where two items seem similar.

## Four-minute walkthrough

After `npm ci`, run `npm run demo` and open `http://localhost:3001` in two separate browser profiles. Sign in as **Finder** in one and **Student** in the other using the local demo shortcuts. The default lexical matcher needs no model download, API key or mail service. Each launch creates a fresh disposable database with 120 reports across all six places, six predefined lost/found pairs and three claim checkpoints. These are **curated checkpoints**, not a measure of live discoveries. The additional map examples exercise nearby searches, overlapping pins and location privacy; see [the nearby report checks](DEMO_SCRIPT.md#nearby-report-checks).

Before starting the timer, use the Finder profile to post two Found reports. For both, choose **Wallet** and **AB4**, retain the prefilled occurrence time, and upload at least one photo of the corresponding fictional wallet. Found reports require a photo. Use fictional objects only.

| Found title | Public description |
| --- | --- |
| Black wallet with a red zipper | Black fabric body; bright red zipper. |
| Red wallet with a black zipper | Red fabric body; black zipper. |

Choose a harmless identifying detail for each wallet and enter it only in that report's private field. Tell the person playing the student the first wallet's detail off-screen. Do not record private proof or pickup codes.

1. **0:00 · Report.** As Student, choose **Report lost item**. Enter `Kalo wallet, lal zipper` and `Black wallet with a red zipper. Class sheshe hariyechi.` Choose Wallet and AB4, retain the prefilled time, and complete the private identifying detail. Publish this fresh report.
2. **1:00 · Compare.** Open **Matches** and locate the new report's wallet candidates. Expand each **Read public description** and inspect the public details; **How this was ranked** explains the evidence. Both Found items mention black, red and a zipper; the colors belong to different parts. In the historical lexical comparison with no occurrence times, both scored 90/100; current scores can differ. A tie is a reason to read, not a reason to send an alert; a similarity score does not establish ownership.
3. **2:00 · Verify.** Choose **Start a claim** on the black-bodied Found wallet's match, confirm the freshly created Lost report is selected, and submit the agreed detail privately. In Finder's **My Recovery → Claims**, review the proof before approving. Use separate sessions so the audience can see who is allowed to act.
4. **3:00 · Return.** In Student's **My Recovery**, open the approved claim to view the pickup code. At the handover, the finder enters the claimant's code in their own **My Recovery → Claims**; English or Bangla digits work. Verify both reports are Returned. If projecting or recording, show the final status, not the private screens. End with the evidence below rather than a claim of campus-wide accuracy.

For a short alternate demo, use the prepared expired ID pickup to show renewal. A desk drop-off label is **reporter-reported**, not confirmation that staff physically received the item.

![Comparison of a Lost and Found report, showing shared, differently worded, and missing public details](showcase-compare.webp)

[Mobile noticeboard screenshot](showcase-mobile.webp). Both images are cropped from disposable Firefox fixtures; they show public report content, not the private sides of a claim.

## What we measured

Counts below are **offline synthetic retrieval decisions**, not people helped, notifications actually delivered, or ownership probabilities. The original frozen set has 25 Found candidates, 10 physical objects described in three languages, and 10 distinct absent-item queries. The additional [challenge](../tests/fixtures/showcase-challenge.json) has 10 candidates and eight distinct queries. Its Lost and Found descriptions were written in separate AI writing contexts from object briefs, after the alert policy was fixed. Several details are missing, delayed, or mistaken. Neither dataset is a substitute for student-authored reports.

| Dataset and provider | Correct first | Correct in saved top 5 | Correct in title-only preview top 3 | Absent item still suggested | Correct alerts on positives | Wrong alerts on positives / on absent |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen · lexical | 18/30 | 30/30 | 28/30 | 6/10 | 3/30 | 0/30 · 0/10 |
| Frozen · local ONNX | 22/30 | 30/30 | 16/30 | 5/10 | 3/30 | 0/30 · 0/10 |
| Challenge · lexical | 3/4 | 3/4 | 2/4 | 3/4 | 0/4 | 0/4 · 0/4 |
| Challenge · local ONNX | 1/4 | 3/4 | 0/4 | 3/4 | 0/4 | 0/4 · 0/4 |

**Interpretation:** the stricter alert rule was quiet on absent items, but it also missed 27 of 30 positive frozen queries and all four real pairs in the synthetic challenge. A student should browse Matches, not wait for a notification. The saved list itself still contains wrong candidates: 57 lexical and 52 ONNX across the 40 frozen queries, and 4 and 5 respectively across the eight challenge queries. The small holdout has only five absent items; at the saved cutoff 5/5 lexical and 4/5 ONNX got a suggestion. Don't generalize these rates, tune against these exposed cases, or claim a larger model was always better.

The preview measure reruns the title with **no** description, category, zone or time against the same pool. It is not the full-report shortlist or a study of live typing. The local run verified 65 full and 40 title-only vectors on the frozen set, plus 18 full and 8 title-only vectors on the challenge; each was finite, normalized and 384-dimensional. The lexical run intentionally used no vectors.

## Reproduce the results

From the project root, use fresh output filenames in an existing directory. The evaluator refuses to overwrite files. The local run requires the optional Transformers runtime and a locally cached model; the evaluator disables cloud keys and model downloads and withholds scores if inference fails.

```sh
npm run eval:matching -- --provider lexical --out frozen-lexical.json
npm run eval:matching -- --provider local --out frozen-local.json
npm run eval:matching -- --provider lexical --challenge tests/fixtures/showcase-challenge.json --out challenge-lexical.json
npm run eval:matching -- --provider local --challenge tests/fixtures/showcase-challenge.json --out challenge-local.json
```

Each JSON includes dataset and source fingerprints, per-query candidates and alert decisions, provider evidence, and split/language summaries. The [original fixture](../tests/fixtures/matching-eval.json) SHA-256 is `0f78aa6421da46a8a0d3135ad3dc6f8a1d2333f1e73e8c3f6e9f0b1d753d1029`; the showcase challenge is `4274cc2d5795eda76092ca906968de6a4a6041fe67ccfda5cc156cab96784201`.

## What to test with students

Give five first-time participants, including Bangla-keyboard users, an object description and an uncoached task: find the plausible item, say which detail matters, and identify who can approve pickup. Include one item that is absent. Record task completion, time, retyping or lost context, wrong claims, and whether anyone interpreted the score as ownership. Collect counts and observations, not proof, codes, names or photos. This usability study has **not** been run.

For an accuracy pilot, have the owner and finder describe each synthetic object separately before anyone sees the search results. Have a separate person label the physical pairs and no-match cases; keep all descriptions of one item in the same split. Agree on both a wrong-alert budget **and** minimum positive coverage before opening the new test set. Report counts by language alongside overall results.
