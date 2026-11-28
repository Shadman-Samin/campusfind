# Phase 3/4 Verification Report

Verified locally on Windows with Node.js 24.16.0. This report covers the matching-reliability work (Phase 3), the showcase seed and presentation polish (Phase 4), and the route/time integration added with them. It is not a production-accuracy or security certification.

This is a historical checkpoint. For the current showcase, including title-only previews, a second challenge and alert coverage, see the [showcase evidence guide](showcase.md#what-we-measured).

## Scope and constraints

- No architecture rewrite, new application dependency, or Phase 5 deployment/security work.
- Scoring weights remain `58% text + 18% zone + 14% category + 10% time`; neural/lexical text blend remains `72/28`; preview threshold `42`, published threshold `55`.
- Photos remain outside matching inputs, and a score is a ranking signal, not an ownership probability.
- The evaluation corpus is frozen: `datasetSha256 = 0f78aa6421da46a8a0d3135ad3dc6f8a1d2333f1e73e8c3f6e9f0b1d753d1029`. Holdout data was not tuned against.

## Phase 3: matching reliability

| File | Change |
| --- | --- |
| `src/ai/banglish.ts` | Boundary-aware concept matching for Latin terms (fixes `provided -> id`, `colored -> red`, `keyboard -> keys`, `headphones -> phone`). Bangla tokenization now retains vowel signs and combining marks. Clause-bounded negation handles negators before and after the term (`not/no/nei/nai/noy/na/নয়/নেই/নাই`). Canonical color families, ambiguous-color markers, separate `headphones`/`charger`/`remote` kinds, and model extraction were added. The legacy embedding-normalization behavior is unchanged. |
| `src/ai/matcher.ts` | Contradiction detection now rejects disjoint item kinds, disjoint models, negated-only concepts, and disjoint certain colors; ambiguous colors remain eligible. Stored/supplied embeddings are validated before use. Text score `<= 0` cannot be rescued by metadata alone. Boilerplate descriptions are stripped before comparison. |

### Evaluation results

Real provider evidence is recorded in the JSON outputs. The lexical provider returned no vectors for all 65 inputs by design; it did not perform neural inference. The local run used `Xenova/paraphrase-multilingual-MiniLM-L12-v2` with `65/65` valid 384-dimensional vectors, norms `0.9999996` to `1.0000003`, and no failed inferences.

| Run | Provider | P@5 | R@5 | No-match FP @55 | No-match FP @42 | False candidates @55 | False candidates @42 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline lexical | lexical | 0.200 | 30/30 | 10/10 | 10/10 | 121 | 265 |
| After lexical | lexical | 0.200 | 30/30 | 6/10 | 7/10 | 57 | 78 |
| Baseline local | local ONNX | 0.200 | 30/30 | 10/10 | 10/10 | 94 | 249 |
| After local | local ONNX | 0.200 | 30/30 | 5/10 | 7/10 | 52 | 80 |

P@5 is capped at `0.200` because each positive query has one relevant item and five reporting slots. R@5 remains `30/30`; no positive item was lost. The no-match false-positive rate at the published threshold dropped from `10/10` to `6/10` (lexical) and `5/10` (local). Development-split no-match queries improved most: lexical `1/5`, local `1/5` at threshold 55.

Residual false positives are concentrated in the holdout split: lexical `5/5`, local `4/5` at threshold 55. One persistent case is an ID-card visitor pass matched against a red ID card because red/red intersects and an affirmative "ID pass" masks the negated `id_card`. Some keys/earbuds-to-distractor overlaps also remain. These are reported honestly rather than tuned against holdout.

### Matching regressions

`tests/matcher.test.ts` contains 21 checks and passes: boundary leakage, Bangla marks, negation, six contradiction cases, seven legitimate/ambiguous cases, metadata-only gating, invalid vectors, provider failure fallback, and the unchanged weight/blend values.

## Route and time integration

- `src/routes/items.ts` adds `parseCampusDateTime()`: date-only and zone-less values are interpreted as Asia/Dhaka (`UTC+06:00`) and stored as UTC epoch milliseconds; explicit `Z`/offset values are honored.
- The report form now submits `occurredAt`, and preview-matches uses the same `occurredAt` and `locationDetail` as publication, so preview and saved scores are computed from the same inputs.
- `POST /api/items/matches/rescore` recalculates scores for existing matches in place. It requires sign-in, keeps match IDs, dismissals, and claims intact, and sends no alerts.
- The UI `Refresh Scores` button is the only refresh path; there is no polling.

## Phase 4: showcase and presentation

- `src/db/init.ts` supports `ensureDbReady(false)` for schema-only setup; `src/db/showcase.ts` seeds a fresh disposable database with 3 users, 13 items, 5 match pairs, 3 claims, and 6 notifications using fixed demonstration IDs.
- The showcase uses real JPEG fixtures and the actual sensitive-ID masking pipeline. Private identifiers are not exposed by public APIs, notifications, or embedding inputs.
- The demo launcher (`npm run demo`) refuses port 3000, uses a fresh database, and supports `--prepare-only`.
- `public/index.html` and `public/app.js` now provide:
  - `Match score: NN/100` and preview `NN/100` wording.
  - Explicit loading, empty, error, and Retry states for feed, matches, activity, and live preview.
  - A complete `Clear Filters` action for search, status, category, and zone.
  - Stale-preview protection via request IDs and account generations.
  - Client-side title and photo validation (type and 5 MB limit).
  - `occurredAt` campus-time input with helper text.
  - Keyboard support: `/` focuses search, `Ctrl/Cmd+Enter` submits the report, `Escape` closes modals.
  - Image error fallback to a neutral "Photo unavailable" placeholder.
- Screenshots were captured and inspected at 1440x900 and 390x844. The desktop and mobile report views, match dashboard, score wording, refresh control, and layout were verified visually with no horizontal overflow.

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed; `dist/server.js` produced. |
| `npm test` | 93 passed, 0 failed. |
| `npm run test:browser` | Passed at 1440x900 and 390x844: full claim workflow and rejection/personal-dismissal workflow, with explicit checks for campus-time UTC storage, score wording, Clear Filters, and the signed-in rescore endpoint. |
| `tests/showcase.test.ts` | Fresh-database isolation, schema-only setup, privacy, seed rollback, and CLI tests passed. |

The browser runner owns the disposable server lifecycle in one foreground call. Test databases remain isolated under the test temporary root; the real `data/campusfind.db` was not used for showcase or browser verification.

## Evidence files

- `E:/Temp_User/opencode/campusfind-phase34-baseline-lexical.json`
- `E:/Temp_User/opencode/campusfind-phase34-baseline-local.json`
- `E:/Temp_User/opencode/campusfind-phase34-after2-lexical.json`
- `E:/Temp_User/opencode/campusfind-phase34-after2-local.json`
- `E:/Temp_User/opencode/campusfind-phase12-1440-*.png` and `campusfind-phase12-390-*.png` (latest browser run screenshots)
- Browser runner log path is printed by each `npm run test:browser` invocation.

## Remaining limitations

- The benchmark is synthetic. Translations are correlated within physical cases, and the holdout contains only five positive physical cases.
- P@5 cannot exceed `0.200` under the current one-gold-item protocol; it is not a useful ceiling comparison by itself.
- Residual no-match false positives remain in the holdout set, especially the visitor-pass/ID-card and keys/earbuds distractor overlaps.
- These limitations describe the original Phase 3/4 run. The [Phase 5 release report](phase5-readiness.md) records the subsequent local hardening, advisory remediation, and final cross-phase verification. No production database was overwritten or remotely deployed.

## Release Recheck

The November 26 release reran the frozen corpus without changing weights, thresholds or holdout labels. P@5 and R@5 remained 0.200 and 1.000 for every split and language. The following counts are **queries with at least one wrong suggestion**, not the number of wrong candidate pairs:

| Slice | Lexical at 55 | Lexical at 42 | ONNX at 55 | ONNX at 42 |
| --- | ---: | ---: | ---: | ---: |
| Development | 1/5 | 2/5 | 1/5 | 2/5 |
| Holdout | 5/5 | 5/5 | 4/5 | 5/5 |
| English | 2/4 | 3/4 | 1/4 | 3/4 |
| Bangla | 2/3 | 2/3 | 2/3 | 2/3 |
| Banglish | 2/3 | 2/3 | 2/3 | 2/3 |

Full per-query rankings, split/language intersections, source hashes and inference evidence are in `E:/Temp_User/opencode/campusfind-20261126-release-final-lexical.json` (file SHA256 `1b7da4c7425e8fe815da3210116340ad9007b083956c3e094b5ff71be07d42ca`) and `campusfind-20261126-release-final-local.json` (`27b540588f876d32717e5e0ef1887ba376e2b70940aebcf3a3450cc43118395e`). To reproduce, run `npm run eval:matching -- --provider lexical --out <new-json-path>` and repeat with `--provider local`. Use a different output filename each time and a cached local model: the evaluator does not download a model or contact cloud providers.

Release regressions now check that invalid calendar dates return 400 on preview and save, refresh is atomic, below-threshold scores stay hidden without losing the original match or dismissal, and no alert is replayed. The preview, dashboard, new-match notification, and publish confirmation use the same score scale. Desktop/mobile checks cover stale responses, keyboard access, and demo-control visibility.
