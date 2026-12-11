# CampusFind test evidence

Measured on 5 December 2026. Unit suite complete: 263 tests, 261 passed, 2 failed, 0 skipped. All requested execution stages are now terminal. Browser full gate timed out; scoped flows completed but failed the strict warning gate. No overall browser pass is claimed.

## Isolation and provenance

All execution is in `presentation/work/test_app`, a copy of source, tests, scripts, public assets and docs. The existing root `node_modules` is reused by a junction for execution; no installation or dependency edits were performed in this test copy. No source, test, root config or development database edits were made. Each stage uses its own `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT`, and disposable `DATABASE_URL`; the Node runners further make unique fixtures. All generated outputs stay under `/presentation`. The browser runner alone starts and stops its disposable server.

| Executed command | Actual result | Count | Raw evidence |
| --- | --- | --- | --- |
| `npm test` | FAIL, exit 1 | 261/263 passed; 2 failed, 0 skipped | `test_logs/01-unit.log` |
| `npm run typecheck` | PASS, exit 0 | Compiler gate, not test cases | `test_logs/02-typecheck.log` |
| `npm run check:design` | PASS, exit 0 | 58/58 contrast pairs; 0 raw colors | `test_logs/02-check-design.log`, `test_app/docs/design-metrics.json` |
| `npm run build` | PASS, exit 0 | Production artifact built | `test_logs/02-build.log` |
| `npm run test:production` | PASS, exit 0 | One lifecycle gate, including restart and handover | `test_logs/04-production.log` |
| `npm run test:zones` | PASS, exit 0 | 8 tests passed, 0 failed/skipped | `test_logs/05-zones.log` |
| `npm run eval:matching -- --provider lexical --out ../test_logs/matching-lexical.json` | PASS, exit 0 | 40 queries / 25 found records | `test_logs/02-eval-matching.log`, `test_logs/matching-lexical.json` |
| `npm run eval:network` | PASS, exit 0 | 40 queries / 25 found records | `test_logs/02-eval-network.log`, `test_app/docs/network-matching-results.json` |

## Current campus matcher: synthetic lexical evaluation

Current frozen-corpus run: P@5 = 0.200 (protocol ceiling with one relevant record and five slots); R@5 = 1.000 (30/30 positive queries); correct first published suggestion = 20/30. At published threshold 55, 6/10 absent-item queries receive at least one false suggestion. Holdout absent-item false positives = 5/5. Draft title-only top-three hits = 28/30. These are small synthetic estimates, not field accuracy. Lexical mode returned no embeddings by design; no neural inference is claimed. Source: `scripts/eval-matching.ts`, frozen `tests/fixtures/matching-eval.json`, `test_logs/matching-lexical.json`.

Historical doc corroboration: `docs/phase34-readiness.md` reports after-lexical P@5=0.200, R@5=30/30 and absent-query FP55=6/10, consistent with this run. Historical local ONNX results in that doc are documentation only, not rerun here. Do not present any historical ONNX measurement as current execution.

## Separate network matcher: current and documented results

`npm run eval:network` reran the same small bilingual corpus, reproducing `docs/MATCHING.md`: Top-1 22/30 = 73.3%; Top-3 30/30 = 100%; candidate precision 30/71 = 42.3% at threshold 40. This is the NETWORK matcher, separate from the campus matcher used by the main campus workflow. Its 8 top-one errors are retained in the JSON result. No image-labeled dataset was used; this does not measure photo recognition or ownership verification.

## Findings and limits

- Matching retains all relevant synthetic positives in the campus top five, but absent-item false suggestions remain: 6/10 overall, including 5/5 holdout. Ranking is a lead, never ownership proof.
- The lexical run performs no neural inference. A later offline `npm run test:local` run passed 37/37 using a copied existing model cache and `env.allowRemoteModels=false`. `npm run test:browser:local` was not rerun. No model download occurred; historical neural matching-evaluation metrics remain separate.
- Production restart and handover gate passed: persisted sessions, thumbnail, encrypted pickup and successful post-restart handover. One gate is not a claim of hosted deployment verification.
- TypeScript and static design checks pass. 58/58 contrast token pairs are static checks; rendered accessibility needs separate browser evidence.
- Docs/UI_REDESIGN_REPORT.md contains historical pending acceptance rows and an explicitly deferred complete Bangla chrome; do not infer full completion merely from source presence.

## Unit suite: confirmed failure details

`npm test` exited 1: **263 tests, 261 passed, 2 failed, 0 skipped**, duration 727579ms. Raw: `test_logs/01-unit.log`; smaller excerpt: `test_logs/01-unit-failure-summary.log`. These are application/contract assertion failures, not subprocess timeouts.

1. `production showcase provisions only missing demo accounts and supports protected sessions` failed at `tests/production.test.ts:213`: the test expected the preexisting items unchanged, but five public showcase reports were additionally inserted. Source: `src/db/init.ts:793-795` now calls both `ensureShowcaseAccounts()` and `ensureShowcaseReports()`; report insertion is in `src/db/showcase-accounts.ts:58+`. This is a production-showcase preservation/contract regression; it does not establish that existing credentials were overwritten.
2. `showcase provisioning never replaces credentials or promotes an existing reserved email` failed at `tests/production.test.ts:254`: login returned HTTP500 with `SQLITE_CONSTRAINT`, expected401. Diagnosis from source: `INSERT OR IGNORE` preserves an existing reserved desk email, so `pub-demo-desk` need not exist; subsequent report seeding assigns that missing ID as owner. The observed failure is HTTP500/constraint; foreign-key owner mismatch is the source-supported cause.

No source/test/config change was made to conceal or repair these failures. The independent built-artifact restart/handover gate still passed; it does not exercise production SHOWCASE_MODE account provisioning. Do not combine these into an overall production certification.

## Browser results: full gate and separate measured subset

### Full default runner

Command: `npm run test:browser`, no focus filter, port 3463, own temp/DB. **TIMEOUT after 1,200,000 ms (20 minutes), exit 1.** The runner watchdog terminated its child and disposable server. Log: `test_logs/03-browser.log`. Completed checks printed Chromium account creation, mouse/keyboard/reduced-motion/touch navigation, and clickable 3D areas/directory/dropdown/fallback/report context. The full end-to-end browser matrix never reached completion; this is incomplete coverage under a time budget, not evidence of a specific application assertion failure. No overall full-browser PASS is claimed.

### Reports-focused runner

Command: `CAMPUSFIND_BROWSER_FOCUS=reports npm run test:browser`, port 3466, separate temp/DB/metrics. **Exit1: strict console-warning assertion failed.** Despite this gate failure, measured scoped checks completed:

- Chromium and Firefox, 1280 px desktop and 360 px mobile: **4/4 complete claim-to-return workflows**. Every flow included report publication, possible match, private ownership proof, finder approval, pickup-code handover, both reports returned, and profile/saved-search state.
- **4 photo-gallery groups**: five-photo upload, validation/removal, guest gallery and enlarged viewer.
- **4 customization groups**: custom subplace, anonymous/public/staff identities, edit persistence, navigation and images.
- **28 axe scans**, **0 serious/critical violations** in measured views; **20 captures**. This is not a claim of zero violations at every severity or on every route.
- **0 uncaught page errors**, **0 external requests**; **7 Firefox warnings** about the preloaded Instrument Sans font not being used quickly enough. The strict `No browser console warnings` assertion failed at `tests/unified-browser.cjs:1807`. Timing/resource interaction may affect such warnings, but their exact cause was not isolated and they are not discarded.

Raw logs: `test_logs/06-browser-reports.log`; structured results: `test_logs/browser-reports-metrics.json`; images: `test_logs/browser-reports-shots/`. The source and assertions were not modified. Report browser flow as PARTIAL, with4/4 scoped flows and 28 axe scans qualified by the warning failure; do not label the whole browser gate PASS.

## Additional cached neural-runtime verification

A complete model cache was found on this PC, so `npm run test:local` was actually run with a preload module setting `env.allowRemoteModels=false` and `env.cacheDir` to a copied cache under `presentation/work/test_logs/model-cache`. Result: **37 tests passed, 0 failed/skipped**, exit 0,10,089.5 ms. Raw `test_logs/07-local-offline.log`; preload `test_logs/offline-model.mjs`. The genuine ONNX/Sharp integration test asserts one finite, nonzero, normalized 384-dimensional embedding and successful sensitive JPEG sanitization in the same process. This verifies inference/runtime coexistence, not neural matching accuracy or local-browser coverage.36 matcher tests overlap the main unit suite; do not sum command counts as unique tests. No new local ONNX corpus evaluation or ONNX browser run was performed.
