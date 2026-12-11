# CampusFind verified project facts

Evidence inspected on 2026-12-05. These facts describe the current unified campus app, not the compatibility network service. Test results belong in test_evidence.md; earlier docs are historical evidence, not today's passes.

## Identity and course
- Product: CampusFind; project description: AI-Based Lost and Found Matching System. [README.md; CAMPUSFIND_PRESENTATION_AGENT_PROMPT.md]
- Team 3, Section 44_B2; Daffodil International University, Department of Software Engineering. Members: Shadman Samin (251-35-536); Nusrat Jahan Neha (251-35-418); Jannatul Ferdous Mim (251-35-079). [CAMPUSFIND_PRESENTATION_AGENT_PROMPT.md]
- Course code, instructor name and separate proposal/course file were not found in the searched README, docs, explanation or audit text/file names. Use “Capstone Project” without inventing either. [README.md; docs/*.md; explanation.md; PROJECT_AUDIT*.md; repository filename search]

## Problem, motivation and objectives
- English, Bangla and Banglish reports can describe the same object differently, making direct comparison difficult. [README.md; explanation.md §§1–2]
- Similar descriptions do not establish ownership: two people may describe the same black wallet. A ranking must remain a lead for human review. [explanation.md §2; docs/showcase.md]
- Public identifying details, ID/card photos and contact information create privacy concerns; proof and precise locations need separate authorization. [src/routes/items.ts sanitizePublicItem; src/services/media.ts; docs/UI_ARCHITECTURE.md]
- A recovery needs a complete loop: report, compare, private claim, finder/desk review, safe code handover, returned status for both reports. [README.md; src/routes/claims.ts]
- Objective 1: collect and search lost/found reports through one place-first interface. [README.md; public/js/pages.js; public/js/wizard.js]
- Objective 2: retrieve plausible multilingual leads using public text and context. [src/ai/banglish.ts; src/ai/matcher.ts]
- Objective 3: explain shared, different and missing details rather than presenting scores as proof. [README.md; public/js/pages.js]
- Objective 4: protect sensitive photos and private ownership details. [src/services/media.ts; src/routes/items.ts; src/routes/claims.ts]
- Objective 5: require human approval and a time-limited code before resolving both reports. [src/routes/claims.ts; src/services/pickup-code.ts]
- No repository research/statistic establishes how many items are lost or how much time/cost is saved. Do not invent impact statistics or campus adoption. [docs/showcase.md evaluation boundaries]

## Users and functional requirements
- Students/report owners: publish LOST reports, browse/filter/search, inspect their leads, claim a FOUND report, access approved pickup. [README.md; src/routes/items.ts; src/routes/claims.ts]
- Finders: publish FOUND reports, store identifying detail privately, review claims, approve/reject, enter code at physical pickup. “Finder” is a workflow role, not a separate database account role. [src/db/schema.ts users; src/routes/claims.ts]
- Campus desk staff: staff-authorized ownership review, custody intake/storage/release, concerns and handover. Minimum Desk capability is implemented; not full institution administration. [src/routes/ui-cases.ts; public/js/account.js; docs/IMPLEMENTED_VS_SIMULATED.md]
- Six compact functional requirements for slide 3: authenticate accounts; publish/search reports; suggest/explain leads; submit private claims; review ownership; confirm pickup/return. [src/routes/auth.ts; src/routes/items.ts; src/routes/claims.ts]
- Additional implemented functions: report wizard with preview, personal dismissal, report editing window, notifications, saved searches/watchlists, messages, sightings, concerns, places/explorer. [README.md; src/routes/watchlists.ts; src/routes/ui-cases.ts; public/js/*.js]

## Non-functional requirements
- Privacy/security: public/private projections, authenticated proof access, HTTP-only signed session cookies, bcrypt password hashes, safe JSON errors, restrictive CSP and origin controls in production. These are controls, not a complete security certification. [src/services/auth.ts; src/routes/auth.ts; src/routes/items.ts; src/app.ts]
- Multilingual input: English/Bangla/Banglish public report matching; Bengali font coverage; shipped UI chrome remains English. [src/ai/banglish.ts; public/tokens.css; docs/IMPLEMENTED_VS_SIMULATED.md]
- Usability/accessibility: visible focus, native form controls/dialogs, labeled controls, reduced-motion support, responsive layouts and area/report list fallback when 3D is unavailable. Current pass/fail must come from measured tests. [docs/DESIGN_SYSTEM.md; public/base.css; public/js/core.js; docs/UI_ARCHITECTURE.md]
- Deployability: Node 20.9+, local SQLite/libSQL or managed remote libSQL; build targets for Node and Vercel; explicit production secrets and durable storage required. [README.md; package.json; src/config.ts]

## Scope and exclusions
- In scope: unified browser app, campus reports and claims, text/context matching, private review, return codes, notifications/watchlists, minimum desk, six place explorers. [README.md; docs/IMPLEMENTED_VS_SIMULATED.md]
- Out of current acceptance scope / future work: semantic image matching, comprehensive OCR/PII or malware detection, institutional identity verification/account recovery, complete Bangla UI, QR handover, advanced analytics, delivery outbox/retry and field accuracy study. [docs/IMPLEMENTED_VS_SIMULATED.md; docs/UI_REDESIGN_REPORT.md]
- Places: DIU, Farmgate, Agargaon, Uttara Center Metro Area, Bashundhara City, Dhaka Medical College Hospital. Central Library reports roll into DIU. [docs/UI_ARCHITECTURE.md; src/routes/ui.ts]
- Explorers are illustrative orientation scenes. Unknown locations map broadly; no surveyed geometry, navigation accuracy, venue partnership or exact interior plan is claimed. [docs/UI_ARCHITECTURE.md; docs/EXPLORER_IMPLEMENTATION.md]
- Historical /api/network tables remain separate; no automatic migration/synchronization into campus reports. Do not attribute network photo fingerprints or its evaluation to the campus matcher. [README.md; docs/UI_ARCHITECTURE.md]

## Architecture and implementation inventory
| Component / module | Real files | Delivered responsibility |
|---|---|---|
| Browser shell, routing and shared state | public/js/app.js, core.js, events.js | Hash routing, account/report state, escaping, API helpers, dialogs/toasts |
| Public report and match views | public/js/pages.js | Home, feed, detail, qualitative lead comparisons |
| Report wizard | public/js/wizard.js | Four-step form, public draft and match previews |
| Recovery workflow | public/js/recovery.js | Claims, private review, pickup and returned state |
| Account and staff Desk | public/js/account.js | Settings, saved searches, inbox and custody |
| Places and 3D | public/js/places.js, public/explorer.js, public/explorer-scene.js, public/vendor/scene.js, public/scene-areas.json | Lazy local Three.js and shared area/report directory |
| HTTP application | src/app.ts, src/routes/auth.ts, items.ts, claims.ts, notifications.ts, watchlists.ts, ui.ts, ui-cases.ts | Hono routes and authorization boundaries |
| Core database | src/db/schema.ts, init.ts, migrations.ts, index.ts | Drizzle/libSQL models and additive migration |
| Text matching | src/ai/matcher.ts, banglish.ts | Concept/token analysis, contradictions, weighted scoring, explanations/alert eligibility |
| Embedding providers | src/ai/provider.ts | Gemini, OpenAI, optional local ONNX, lexical fallback |
| Photos and privacy | src/services/media.ts, src/db/fixture-photo.ts | Validate/decode, normalize, blur sensitive public variant, authorize originals |
| Handover protection | src/services/pickup-code.ts, src/routes/claims.ts | Random six-digit codes, encrypted storage, expiry/lockout and transactional return |
| Account protection | src/services/auth.ts, auth-limit.ts, src/routes/auth.ts | Signed cookies, password hashing, login controls |
| Report revision | src/services/report-edit.ts | Limited editing, re-embedding and match reconciliation |
| Location and report identity | src/services/location.ts, report-identity.ts | Public/private location handling and identity guards |
| Notifications and subscriptions | src/services/notification-events.ts, public-notifications.ts, watchlists.ts, email.ts | Inbox notices, preferences, saved searches, optional SMTP |
| Disposable showcase | src/demo.ts, src/db/showcase.ts, showcase-accounts.ts | Fresh demo database with seeded cases; no dev DB reset |
| Build/deployment | package.json, src/start.ts, api/hono.ts, Dockerfile, render.yaml, vercel.json | Node / Vercel / container deployment paths |
| Checks | tests/run.cjs, tests/run-browser.cjs, tests/run-production.cjs, scripts/check-design.mjs, scripts/eval-matching.ts | Runner-owned disposable verification and offline evaluation |

Tech stack row: TypeScript · Hono · Zod · Drizzle · libSQL/SQLite · Sharp · Vanilla ES modules · Three.js. EmbeddingProvider is optional/pluggable, not an always-active neural model. [package.json; README.md; src/ai/provider.ts]

## Data entities (no diagram to be drawn)
- users: student/staff role, account identity and password hash. [src/db/schema.ts]
- items: LOST/FOUND report, owner, public details, private detail/location/photo references, embedding, status. item_photos stores extra photo positions. [src/db/schema.ts]
- matches and match_dismissals: lost/found relation, ranking/reasons and personal dismissal. [src/db/schema.ts]
- claims: found item, claimant-owned lost item, claimant, private proof, decision/status, encrypted code, expiry, attempts and reviewer note. [src/db/schema.ts]
- notifications/preferences/events, saved_searches, watchlists: delivery preference, deduplication and personal follow-up. [src/db/schema.ts]
- custody_records/events and audit_events: operational custody/audit schema. Unified minimum case coordination additionally uses ui_case_notes. Do not claim every planned operations schema is exposed by the UI. [src/db/schema.ts; src/routes/ui-cases.ts]
- Claim lifecycle: PENDING → APPROVED or REJECTED; APPROVED → COMPLETED at successful handover. Public reports reach RETURNED together. [src/routes/claims.ts; src/db/schema.ts]

## Design decisions and reasons
1. Hybrid multi-signal matching: public text plus zone/category/time adds context; contradictions and weak-text guards reduce metadata-only false leads. Base formula is 0.58 text + 0.18 zone + 0.14 category + 0.10 time, with implementation guards/bonuses; it is not a calibrated probability. [src/ai/matcher.ts computeMatch]
2. One LOST-to-FOUND claim: owned LOST report is required; transactions and unique winner indexes prevent competing completed ownership links. [src/routes/claims.ts; src/db/schema.ts]
3. Separate public details and private proof: matching uses public title/description/context; report photos, private answers and exact private locations do not affect the campus score. [src/db/schema.ts matchColumns; src/ai/matcher.ts; README.md]
4. Pickup expires after 24 hours and locks after five wrong attempts: limits exposure; explicit finder/staff renewal is needed. Stored code is AES-256-GCM sealed with claim ID as authenticated data. Only approved claimant sees the active code; finder enters it. [src/routes/claims.ts CODE_TTL/MAX_CODE_ATTEMPTS; src/services/pickup-code.ts]
5. One campus system of record: read adapters reuse report IDs across feed/places/explorer/recovery to avoid duplicate recovery lifecycles. [src/routes/ui.ts; docs/UI_ARCHITECTURE.md]
6. Pluggable provider with lexical fallback: an offline deterministic demo works without cloud keys or a model download; actual provider/scorer status must be disclosed. [src/ai/provider.ts; src/demo.ts; README.md]
7. Missing metadata earns zero and cannot substitute for real text; a published lead does not necessarily trigger an alert. The best eligible alert needs distinctive corroboration and a margin over its runner-up. [src/ai/matcher.ts; README.md]
8. Demo is disposable: each npm run demo launch creates fresh temporary data. Never use npm run dev for this deck's capture/tests. [src/demo.ts; README.md]

## Honest limits and future work
- Small synthetic evaluation is available; no student-authored field accuracy, campus-wide adoption, impact or usability study has been demonstrated. [docs/showcase.md]
- Similar objects still generate false leads, and conservative alerts miss positive pairs; users should inspect Matches rather than rely on alerts. [docs/showcase.md]
- Full Bangla interface and complete strings extraction are deferred, while multilingual report input is implemented. [docs/UI_REDESIGN_REPORT.md; docs/IMPLEMENTED_VS_SIMULATED.md]
- Semantic image matching is absent from the campus score; blur/contact masking are best-effort safeguards, not comprehensive personal-data detection. [README.md; docs/IMPLEMENTED_VS_SIMULATED.md]
- Hosted durability, load/scale, live SMTP delivery, account recovery and institutional identity validation need further independent verification. Production restart check is local evidence only. [docs/phase5-readiness.md; docs/IMPLEMENTED_VS_SIMULATED.md]
- Future priorities: independent bilingual student pilot; matcher calibration against unseen objects/no-match cases; complete Bangla chrome; delivery outbox/retry; institutional identity/account recovery; deployment rehearsal and performance/pagination. These are proposals, not delivered features. [docs/showcase.md; docs/UI_REDESIGN_REPORT.md]

## Asset exception — important for final report
- CURRENT bundled JPEGs are all original object illustrations, explicitly NOT real photographs. src/db/photos/ATTRIBUTION.md and scripts/generate-demo-art.mjs are authoritative over stale README/UI docs. The app re-encodes these assets through Sharp. [src/db/photos/ATTRIBUTION.md; src/db/fixture-photo.ts]
- LEGACY-PHOTOS.md records historical licensed real photos that have been replaced and are no longer bundled. It is not a license record for current illustrations. [src/db/photos/LEGACY-PHOTOS.md]
- Therefore the brief's requirement for real seeded report photographs cannot be satisfied without altering fixtures, which is forbidden. Do not invent, redownload, replace or relabel them. Capture real UI; report this exception explicitly and avoid item-art screenshots where practical. [CAMPUSFIND_PRESENTATION_AGENT_PROMPT.md hard rule 5]
- Current illustration filenames: airpods-case.jpg, anker-powercore.jpg, backpack.jpg, bike-key.jpg, blank-badge.jpg, casio-f91w.jpg, earbuds-and-case.jpg, earbuds-case.jpg, house-key.jpg, keys-on-ring.jpg, keys-on-stone.jpg, light-powerbank.jpg, travel-wallet.jpg, wallet-back.jpg, wallet-front.jpg. [src/db/photos/ATTRIBUTION.md; directory inventory]
- docs/DEMO_SCRIPT.md also has stale 2D references; current architecture says accessible area/report directory, with illustrative 3D. Follow current source/UI when narrating. [docs/UI_ARCHITECTURE.md; public/js/places.js]
