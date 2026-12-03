# CampusFind Project Audit

**Inspection date:** 2026-12-02  
**Scope:** read-only code review and local verification of the committed `development` source. No application code, database, configuration, or existing files were changed. Only this report, source appendices, and requested screenshot evidence were added.  
**Evidence key:** paths are repository-relative; line numbers refer to checked-out source. `WORKING` means observed in the listed run, not a claim about production deployment. `PARTIAL` means functional implementation with known gaps. `STUB/MOCK` means simulated/demo-only behavior. `NOT IMPLEMENTED` means none found. `UNKNOWN` means not verified.

## 1. Overview

CampusFind is a university lost/found report and recovery application. Students publish reports, browse/filter, compare possible matches, submit a claim, privately prove ownership, and complete a human-reviewed return. There are **two distinct UI/data flows**: the older campus app (`/` or `/index.html`) and newer Beacon recovery network (`/network.html`). Beacon adds place/zone, organization desk, inbox, recovery-state, simulation, and schematic explorer capabilities. Beacon recovery records do not automatically migrate or synchronize with campus-app records (`docs/IMPLEMENTED_VS_SIMULATED.md:3-5`).

Intended users are students/finders; staff act as reviewers. New account registration always creates a `student`; no user-facing staff/admin provisioning form exists (`src/routes/auth.ts:15-20,82-103`; `src/network/routes.ts:31-51`).

**Campus flow observed:** browse → sign in → report loss/found (photo required for found) → preview matches → compare evidence → submit claim linked to claimant-owned loss → owner/staff reviews proof → claimant gets pickup code → finder/staff validates → both reports become returned. Browser tests exercise this path and rejection/personal dismissal (`tests/browser-flow.cjs:92-112,151-168,216-339,398-422`).

**Beacon flow observed:** discover reports/places → view place/report/match → filter reports → create report/sighting → claim → review/custody/dispute/message/handover → inbox and event history. Demo actors are simulated; their actions write real records in the disposable DB (`public/network.html:45-63`; `docs/IMPLEMENTED_VS_SIMULATED.md:33-48`).

### Repository layout (depth 3)

Build artifacts, `.git` and `node_modules` omitted. Ignored `.env`, `data/`, `uploads/`, `.recovery-work/`, and local logs exist; their values/contents were not read.

```text
.github/                         CI workflow
  workflows/
.recovery-work/                  ignored local evidence, logs, DB copy and scratch files
  app/ baseline/ browser-* / core/ design/ explorer/ firefox-delivery/
.superpowers/                    planning workflow state
  sdd/2026-11-29-campusfind-recovery-operations-plan/
api/                             Vercel Hono entrypoint and generated function bundle
audit_screenshots/               requested desktop/mobile captures
data/                            ignored local DB and QA captures
  qa-firefox/
docs/                            design, readiness, evaluation and screenshots
  screenshots/{before,after}/
  superpowers/{plans,specs}/
public/                          two browser apps, styles, fonts, icons and 3D bundle
  fonts/ vendor/
scripts/                         build, design checks, seed and evaluation CLIs
src/                             Hono/TypeScript application
  ai/                            bilingual matcher, rules and provider adapters
  db/                            Drizzle schema, init, migrations, seeds and photos
    photos/
  domain/                        authorization and shared types
  network/                       separate Beacon recovery logic, SQL store and routes
  routes/                         campus auth, item, claim, notification, watchlist APIs
  services/                       auth, media, email, location, pickup and notification services
tests/                           Node tests, browser flows, fixtures and disposable runners
  fixtures/
uploads/                         ignored local media
  private/ public/
```

Top-level source/config files include `.dockerignore`, `.env.example`, `.gitignore`, `.vercelignore`, `AGENTS.md`, `Dockerfile`, `README.md`, `render.yaml`, `vercel.json`, `tsconfig.json`, `package.json`/lock, `diu_campus_map_accuracy_refined.html`, `MASTER_AGENT_PROMPT.md`, `RECOVERY_AGENT_PROMPT.md`, and `UI_3D_SPEC.md`. The ignored `.env`, local database, uploads and logs are present but were not read. Screenshot subdirectories contain the listed capture sets; bundle/build outputs are omitted from this tree.

Other top-level files include `package.json`, lockfile, `.env.example`, README, hosting configs, Dockerfile, TypeScript config, recovery/design specs, and `diu_campus_map_accuracy_refined.html`. Local `data/campusfind.db` was not opened or used.

### Stack and exact locked versions

- Node engine `>=20.9.0`; observed Node `v24.16.0`, npm `11.13.0` (`package.json:54-57`).
- Frontend is vanilla HTML/CSS/JavaScript; no React/Vue/Angular. Beacon is vanilla JS with lazy Three.js; campus UI uses generated Tailwind utilities (`package.json:6-27`; `public/index.html:1-18`; `public/network.html:1-16`).
- Hono `4.13.22`, `@hono/node-server 2.1.11`, Zod `4.6.7`; Drizzle `0.45.4`, libSQL client `0.18.0`; esbuild `0.28.2`, TypeScript `5.9.3`, tsx `4.23.15` (locked in `package-lock.json:1-38`).
- Auth: bcryptjs `2.4.3`, jose `5.10.0`; images: sharp `0.35.5`; Three.js `0.187.0`; Tailwind CSS `3.4.19` (`package.json:30-53`).
- AI choices are optional Gemini/OpenAI embeddings, local Transformers.js ONNX, or built-in lexical fallback (`src/ai/provider.ts:9-155`). Beacon uses a separate deterministic lexical/metadata/photo-fingerprint scorer (`src/network/matching.ts:1-41`).
- Hosting configs declare Render free Node blueprint and Vercel static public + serverless API (`render.yaml:1-37`; `vercel.json:1-13`). No active deployment verified.

## 2. How to run

```text
npm ci
npm run dev
# http://localhost:3000 (campus app); http://localhost:3000/network.html (Beacon)
```

`dev` is `tsx watch src/server.ts`; the Node server serves `public/` and API (`package.json:6-12`; `src/server.ts:1-25`). Local DB default is `file:./data/campusfind.db`; demo seed disabled by default. `DEMO_MODE=true` explicitly enables local demo (`README.md:15-26`; `.env.example:1-42`). `npm run demo` uses a fresh temporary DB and port 3001 (`README.md:28-32`).

Production local build:

```text
npm ci
npm run build
npm start
```

Production requires `JWT_SECRET`, independent `HANDOVER_KEY`, HTTPS `APP_URL`, explicit durable `DATABASE_URL`, `DATABASE_AUTH_TOKEN` for remote libSQL, and `STORAGE_MODE=db` (`src/config.ts:18-37`). SMTP and AI keys are optional.

**Environment variable names only:** `PORT`, `HOST`, `NODE_ENV`, `DEMO_MODE`, `APP_URL`, `JWT_SECRET`, `HANDOVER_KEY`, `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `AI_PROVIDER`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `STORAGE_MODE`, `REPORT_EDIT_WINDOW_HOURS`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ALLOWED_EMAIL_DOMAIN`, `VERCEL`, `VERCEL_ENV`, `RENDER`, `ENV`, `DOTENV_CONFIG_PATH`, and test-only `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT`, `CAMPUSFIND_BROWSER_AI` (`.env.example:1-42`; `src/config.ts:6-72`; `tests/run-browser.cjs:56-76`).

**Execution:** First `npm test` failed before tests because temp parent for `mkdtemp` did not exist (`ENOENT`). Created it outside workspace and reran: **227/227 passed**. `npm run test:browser` passed Firefox report/claim/handover and Beacon browser flows. `npm run test:beacon` passed main Chromium responsive/error/motion/performance assertions. Optional independent Browser Use CLI screenshot/AX substep exited 1 with a Python CLI traceback; precise cause is UNKNOWN from truncated diagnostic; enclosing suite exited 0. `npm run typecheck` passed. `npm run build` passed with nonfatal outdated Browserslist/caniuse-lite warning. No app run against `data/campusfind.db`; tests used disposable databases outside project.

## 3. Feature matrix

| Feature | Status | Evidence / observation |
|---|---|---|
| Registration/login/logout | **WORKING** | Student registration, bcrypt, cookie session; unit tests and demo login. `src/routes/auth.ts:57-141`; `src/services/auth.ts:20-59`. |
| Roles (user/admin) | **PARTIAL** | student/staff; staff broad access; no staff enrollment or admin page. Beacon separately has organization membership. `src/routes/auth.ts:82-103`; `src/domain/authorization.ts:29-38`. |
| Report lost | **WORKING** | Authenticated create, validate, persist and match. `src/routes/items.ts:373-475`; browser flow. |
| Report found | **WORKING** | Found report requires photo; browser flow posts photo. `src/routes/items.ts:373-417`. |
| Image upload | **WORKING** | Sharp decode/resize/JPEG; sensitive blur; 4MB Vercel/5MB otherwise. No object store. `src/services/media.ts:20-83`; `src/config.ts:63-64`. |
| Search/browse/filter | **WORKING, scale-limited** | Public filtered feed; no pagination, filtering/ranking in memory. `src/routes/items.ts:121-160`. |
| AI matching | **PARTIAL** | Optional text embeddings + lexical rules; no primary image input; Beacon uses distinct coarse photo fingerprint. `src/ai/matcher.ts:292-407`; `src/network/matching.ts:18-40`. |
| Scores/ranking | **WORKING, uncalibrated** | Heuristic 0-100; 55 stored threshold; preview 42/top 3. Synthetic benchmark, not field accuracy. `src/ai/matcher.ts:274-286,351-405`; `docs/phase34-readiness.md:25-35`. |
| Match notifications | **PARTIAL** | In-app for qualifying distinct leader; optional SMTP; inline best-effort, no queue/retry. `src/routes/items.ts:425-463`; `src/services/email.ts:6-44`. |
| Claim/verification | **WORKING** | Claim linked to claimant-owned LOST; owner/staff review; 24-hour pickup code, five-attempt lock, handover. Browser tests passed. `src/routes/claims.ts:57-103,202-315`. |
| Finder-owner contact | **PARTIAL** | Approved claimant can see poster email; no legacy direct chat. Beacon has scoped messages. `src/routes/claims.ts:135-160`; `src/network/routes.ts:441-462`. |
| Status updates | **WORKING** | Open/claimed/returned; completed handover closes both reports. `src/routes/claims.ts:35-53,267-315`. |
| Admin moderation/dashboard | **PARTIAL** | Staff claim/report access; no dedicated admin UI or general flagged-content moderation. Beacon has org desk/custody/disputes. `src/routes/claims.ts:119-120,164-195`; `src/network/routes.ts:319-440`. |
| Profile page | **NOT IMPLEMENTED** | No profile/editor/password settings page found; identity only in header/session. `public/index.html:205-257`; `src/routes/auth.ts:50-55`. |
| History | **PARTIAL** | My Activity includes reports and claim history; Beacon persists event history. No general campus account timeline. `src/routes/claims.ts:106-198`; `src/network/routes.ts:453-459`. |
| Email/in-app notices | **PARTIAL** | Persistent in-app inbox; optional SMTP; failures swallowed/no durable retry; some sends bypass preference flags. `src/routes/notifications.ts:9-37`; `src/services/email.ts:6-44`. |
| Report editing | **WORKING** | Owner-only/open/unclaimed/time-window, re-score; tests pass. `src/routes/items.ts:288-350`; `src/services/report-edit.ts:17-148`. |
| Saved search/watchlist | **PARTIAL** | Authenticated APIs/services exist; complete visible workflow unclear/absent. `src/routes/watchlists.ts:16-72`; `public/index.html:205-257`. |

## 4. AI matching deep dive

### Two separate scorers

**Campus app:** `src/ai/matcher.ts`; `MatchableItem` has text/category/zone/location/time/vector but **no image field** (`src/ai/matcher.ts:130-151`). Photos do not affect campus matching (`docs/phase34-readiness.md:10-14`; `tests/matcher.test.ts:199-216`). Text uses title + public description; English/Bangla/Banglish aliases, negation and part-aware contradiction logic are hand maintained, not a trained Bangla model (`src/ai/banglish.ts:7-100,229-329`).

Provider `auto` selects Gemini if configured, then OpenAI, then local MiniLM outside Vercel, otherwise lexical; explicit provider modes exist (`src/ai/provider.ts:130-155`; `src/config.ts:59-61`). Cloud calls have no explicit timeout/retry and catch errors into `null`; fallback can silently become lexical (`src/ai/provider.ts:20-36,51-69,73-125`; matcher fallback `:160-168`). Browser/tests used lexical and blocked egress, so cloud APIs and free quotas are **UNKNOWN**.

Create/edit embedding text is title, description, category, zone; comparator is title + public description (`src/routes/items.ts:321-327,395-417`; `src/ai/matcher.ts:9-18,153-158`). Draft preview receives `locationDetail` in `buildItemText(fields)` while persisted create/edit omit it—input mismatch (`src/routes/items.ts:162-196,321-327,395-397`). Date does not enter embedding; it is a later bucket score. Exact location detail does not drive pair comparator.

Matching triggers on report submission, rescoring on edit, and explicit authenticated `POST /api/items/matches/rescore`; no cron/worker trigger was found (`src/routes/items.ts:162-196,247-267,373-463`; `src/services/report-edit.ts:54-121`). New reports scan every opposite type non-returned record synchronously; no retrieval index/category/date shortlist (`src/routes/items.ts:425-463`). Preview ≥42/top 3; persisted suggestions ≥55. Alert additionally requires distinctive text evidence and ≥10-point lead. Matching does not confer ownership.

```text
if text contradiction or empty public text: score = 0
else text = lexical, or 0.72*cosine + 0.28*lexical (valid vectors)
     text += bounded distinctive-detail boost
     raw = 0.58*text + 0.18*exact-zone + 0.14*exact-category + 0.10*time-bucket
     score = round(100*raw) + detail bonus, capped at 98
save candidate >=55; draft preview >=42, top 3
alert only when leader >=55, has text anchor and is >=10 above runner-up
```

Evidence: `src/ai/matcher.ts:274-286,292-405`; trigger and persistence: `src/routes/items.ts:425-463`. Similarity is a rank heuristic, not probability. The score can be high while alert evidence is false.

### Direct score probes

All calls used null embeddings, lexical `computeMatch`, exact same category/zone and dates one hour apart. These are direct synthetic calls, not accuracy estimates or DB writes.

| Pair | Lost → found text | Score | Observation |
|---|---|---:|---|
| Earbuds | “White wireless earbuds in a scratched black case” → “Small black earbud case with white buds; scratch on lid” | 90 | Plausible high candidate; alert evidence false. |
| Keys | “Three brass keys on a red woven keychain” → “Found 3 brass keys attached to a red braided ring” | 98 | Sensible paraphrase; alert evidence true. |
| Wallet negative | “Black leather wallet with silver bird engraving” → “Brown leather purse with gold flower embossing” | 0 | Expected contradiction rejection. |
| Charger/phone | “USB-C laptop charger, 65W Lenovo” → “White iPhone wall adapter, 20W” | 0 | Expected item-kind conflict. |
| Phone | “Blue phone with cracked corner and clear case” → “Smartphone in transparent case; blue back, crack lower right” | 89 | Plausible candidate; no alert evidence. |
| Bangla/English | “কালো চামড়ার মানিব্যাগ, রুপালি পাখির নকশা” → “Black leather wallet with a silver bird design” | 92 | This cross-lingual case works; no alert evidence. |
| Color mismatch | “Blue backpack with yellow zipper” → “Green backpack with yellow zipper” | 98 | **False positive risk:** shared generic/bag details and metadata dominate; body color contradiction missed. |
| Generic duplicate wording | “Black leather wallet” → separate “Black leather wallet” | 98 | **False positive risk:** physically distinct items indistinguishable from generic reports. |

Existing synthetic campus benchmark reports no-match query false suggestions at threshold 55: 6/10 lexical, 5/10 ONNX; holdout remains 5/5 lexical and 4/5 ONNX (`docs/phase34-readiness.md:25-35,86-105`). Separate Beacon synthetic benchmark reports Top-1 22/30, Top-3 30/30, candidate precision 30/71; it is a different scorer/dataset (`docs/MATCHING.md:3-23`). Neither is field accuracy.

**Beacon matcher:** 44% text, 16% attributes, 16% place, 14% forward-time decay, 10% 64-bit public-photo perceptual fingerprint (`src/network/matching.ts:1-41`). Fingerprint is not semantic image recognition; no labeled image accuracy corpus (`docs/MATCHING.md:3-7,21-23`).

**Weaknesses:** high-score generic false positives; no campus field data/calibration; no primary semantic image matching; no image-only matching; synchronous O(N) scan; silent provider fallback; provider cost/quotas UNKNOWN; preview-vs-persisted embedding mismatch; explanatory score is not calibrated confidence. The rules can also miss part-specific color conflicts as the direct probe demonstrates.

## 5. Backend and data

### Campus API inventory

Routes mount at `src/app.ts:97-102`. All path shapes and representative response summaries below follow route code. “Verified” is only local test behavior, not host behavior.

| Method/path | Auth | Request → response summary | Status/evidence |
|---|---|---|---|
| GET `/api/health` | None | none → readiness/provider/mail/photo limit | **WORKING** runner health, `src/app.ts:64-79`. |
| GET `/api/auth/me`; POST `/register`, `/login`, `/logout` | me optional; register/login public; logout cookie | credentials → user; session query → user/count; logout `{ok}` | **WORKING**, `src/routes/auth.ts:50-141`. |
| GET `/api/items` | Public | `q,type,category,color,place,date,sort` → item list | **WORKING**, unpaged, `src/routes/items.ts:121-160`. |
| POST `/api/items` | Session | report JSON/multipart → item + match summary | **WORKING** browser, `src/routes/items.ts:373-475`. |
| POST `/api/items/preview-matches` | Session | draft fields → up to 3 candidates ≥42 | **WORKING**, `src/routes/items.ts:163-197`. |
| GET `/api/items/matches` | Session | none → all qualifying public match pairs | **WORKING**, global account scope issue, `src/routes/items.ts:200-225`. |
| PATCH `/api/items/matches/:id/dismiss`; POST `/matches/rescore` | Session | dismiss flag → personal result; no body → updated count | **WORKING**, rescore global, `src/routes/items.ts:228-267`. |
| GET `/api/items/:id`, `/:id/thumbnail` | Public | ID → safe report/JPEG | **WORKING**, `src/routes/items.ts:269-285,352-370`. |
| GET `/api/items/:id/private-location` | Session + owner/staff | ID → exact private location | **WORKING** source/tests, `src/routes/items.ts:276-285`. |
| PATCH `/api/items/:id` | Session + owner/policy | editable fields/revision/photo → report and pair reconciliation | **WORKING**, `src/routes/items.ts:288-350`. |
| POST `/api/claims`; GET `/my-activity` | Session | found/lost IDs + proof → claim; no body → own reports/claims/history | **WORKING**, `src/routes/claims.ts:57-198`. |
| PATCH `/api/claims/:id/review`; POST `/:id/complete-handover` | Session + report owner/staff | decision/note/link → status; six-digit code → returned | **WORKING**, `src/routes/claims.ts:202-315`. |
| GET `/api/notifications`; POST `/read`; GET/PATCH `/preferences` | Session | list/read IDs/preferences → persisted notice state | **WORKING**, `src/routes/notifications.ts:9-37`. |
| GET `/api/auth/notifications`; POST `/notifications/read` | Session | inbox/read ids → sanitized list/count | **WORKING**, `src/routes/auth.ts:143-172`. |
| GET `/api/watchlists`; POST/PATCH/DELETE `/searches...`, `/items/:id` | Session | saved search/item IDs/status → owned CRUD | **PARTIAL** UI unclear, API `src/routes/watchlists.ts:16-72`. |
| GET `/api/uploads/public/:filename` | Public; DB report reference required | filename → JPEG/404 | **WORKING** source, `src/app.ts:81-95`. |

### Beacon API inventory

Mounted `/api/network`; live writes require CampusFind session. Demo persona/reset/clock/play routes require explicit demo mode (production rejects it). Actor/cookie/scope: `src/network/routes.ts:31-85`.

| Methods/paths | Request/result / status |
|---|---|
| GET `/session`; POST `/logout` | session summary / clear cookie; **WORKING** `:62-63`. |
| POST `/demo/session`, `/demo/reset`, `/demo/clock`, `/demo/play` | persona/scenario/control; **STUB/MOCK persona**, real isolated DB actions; `:73-116,473-504`. |
| GET `/places`, `/places/:id/zones`, `/places/:id/zone-activity` | places/zones/reports and signed-in stored matches; **WORKING**, DIU browser verified; `:117-177`. |
| POST `/places/:id/follow` | session follow; **PARTIAL** `:178`. |
| GET `/reports`; POST `/reports`; GET `/reports/:id/photo`; POST `/reports/:id/state` | public list, create/photo/state; **WORKING** `:179-222`. |
| POST `/matches/compute`; GET `/matches`; POST `/matches/:id/state` | explicit scoring/ranked evidence/state update; **WORKING**, manual compute (no cron); `:223-246`. |
| POST `/sightings`; GET `/sightings`; POST `/sightings/:id/state` | create/list/state; **WORKING** `:247-266`. |
| POST `/claims`; POST `/claims/:id/verify`, `/review`, `/withdraw`, `/dispute` | claim/proof/review/withdraw/dispute; **WORKING** scenario tests `:267-350`. |
| POST `/disputes/:id/state`; POST `/custody`; POST `/custody/:id/state` | decisions/intake/state; **WORKING** local tests `:351-376`. |
| POST `/handovers`; POST `/handovers/:id/token`, `/complete` | create/token/complete; **WORKING** text-token tests; no QR camera `:377-440`. |
| POST `/messages`; GET `/activity`, `/notifications`; POST `/notifications/:id/read`, `/preferences` | messages/history/inbox; **WORKING** `:441-462`. |
| GET `/events`, `/architecture`, `/demo/script`; POST `/demo/play` | presenter history, architecture, script; **WORKING/MOCK** `:463-504`. |

### Schema/storage

Drizzle schema and SQL initialization are `src/db/schema.ts:1-207` and `src/db/init.ts:15-205`.

| Tables | Main fields/relations |
|---|---|
| `users` | text id/email/name/student_id/password_hash/role; unique email. |
| `items` | owner/type/title/category/zone/public+private location/description/private verification/verify prompt/media/embedding/status; timestamps and sensitive flag; user FK. |
| `matches`, `match_dismissals` | lost/found item FKs, integer score/reasons/timestamp; per-user composite dismissal PK. |
| `claims` | item/lost item/claimant FKs, proof/status/handover envelope/expiry/attempts/reviewer note; partial unique winner and active claim constraints. |
| `notifications`, `notification_preferences`, `notification_events` | user-linked notices, preference flags, dedupe keys. |
| `saved_searches`, `watchlists` | JSON query/hash and user/item refs with unique pairs. |
| `audit_events`, `custody_records`, `custody_events` | event trail, state/location/staff assignment, idempotency. |
| `scheduled_jobs`, `image_indexes` | job/lease data and image metadata/vector/fingerprint slots; no live semantic image worker verified. |
| Network tables | raw SQL namespace for scoped reports, candidates, claims, events, disputes, custody, notifications and zones (`src/network/store.ts:12-50`). |

Useful indexes: `items.created_at`, notification user/read/time, unique email, selected claim/search/watchlist/event constraints and auth expiry (`src/db/init.ts:197-205,301-310`; `src/db/schema.ts:4-207`). No obvious indexes for item type/category/zone, matches lost/found, or common claim scans. Feed/search/matches/activity are unpaged and some fetch whole tables then filter in JS (`src/routes/items.ts:129-147,203-223`; `src/routes/claims.ts:110-117`).

### Validation, errors, logging

Zod schemas cover auth/claims and report fields. Body limits: text 32KB, item photo 4/5MB plus form overhead, network report 8MB outer then decoded-photo validation (`src/app.ts:52-60`; `src/config.ts:63-64`; `src/network/routes.ts:184-212`). Errors return sanitized generic 500 or 400/409; logs print error class/code, not request body (`src/app.ts:21-31`). Media stored on local disk in development; base64 in database for production; no external object storage or virus scan (`src/services/media.ts:20-83`). Email send is inline/best effort with no queue/retry (`src/services/email.ts:6-44`).

## 6. Frontend and UI/UX

### Screens/routes

No framework router: legacy app has four main views plus dialogs; Beacon has eight nav views and dynamic place/explorer routes (`public/index.html:205-257,261-480`; `public/network.html:31-67`; `public/network.js:135-180`).

| App route/view | Purpose |
|---|---|
| Campus `/`/`#feed` | public report feed/search |
| Campus `#report` | lost/found form, upload, private proof, preview |
| Campus `#matches` | score/evidence and pair comparison |
| Campus `#activity` | own reports, claims, review, pickup and history |
| Campus dialogs | auth/register, report detail/claim, notifications |
| Beacon `/network.html` home | place-first search/map/recent activity |
| Beacon `places`, dynamic `place` | schematic and venue activity |
| Beacon `reports` | filterable public reports |
| Beacon `report-form` | report/sighting fields and zone selector |
| Beacon `matches` | Match Intelligence evidence |
| Beacon `activity` | recovery desk, claims/custody/disputes/handover |
| Beacon `inbox` | messages/notifications/preferences |
| Beacon `simulation` | presenter-only scripted scenarios |
| Beacon `architecture` | described components/data flows |
| Beacon `explorer` | Farmgate/DIU schematic venue explorer |

No profile editor or separate admin page. Screenshots below include main task states; they do not exhaust every loading/error/modal state.

### Screenshot index and critique

All captures are in `audit_screenshots/`. Desktop 1280/1440px, mobile 360/390px; isolated Chromium recovery tests and isolated Firefox campus tests. No live DB/private proof used.

| View | Desktop / mobile files | Critique |
|---|---|---|
| Campus feed | `legacy-feed-desktop.png` / `legacy-feed-mobile.png` | Search/actions clear; screenshot has test title/toast; uneven card heights and one generic brown media block. |
| Campus report | `legacy-report-desktop.png` / `legacy-report-mobile.png` | Grouped fields, functional preview; long mobile scroll. |
| Campus matches | `legacy-matches-desktop.png` / `legacy-matches-mobile.png` | Comparison exists; score/evidence density is technical; score still looks authoritative despite disclaimer. |
| Campus claim | `legacy-claim-desktop.png` / `legacy-claim-mobile.png` | Dialog works; proof flow needs strong privacy copy. |
| Campus pending/returned | `legacy-pending-desktop.png`, `legacy-returned-desktop.png` and `-mobile.png` variants | State visible; no profile/history nav beyond My Activity. |
| Beacon discover | `network-home-desktop.png` / `network-home-mobile.png` | Polished place-first map; demo presenter block below fold makes the page long. |
| Beacon places/reports/form | `network-places-*`, `network-reports-*`, `network-form-*` | Filters and page hierarchy read well; map explicitly schematic; forms still long on phone. |
| Beacon matches/activity/inbox | `network-matches-*`, `network-activity-*`, `network-inbox-*` | Stronger evidence transparency; Match Intelligence and recovery desk are dense/technical for students. |
| Beacon explorer/DIU | `network-explorer-*`, `network-diu-explorer-*` | Visual labels overlap, geometry deliberately approximate; supported reports map, unsupported places remain unplaced. |

Beacon has a real token/theme/font/icon system and accessible SVG/2D/reduced-motion venue fallback (`public/tokens.css:1-33`; `public/explorer.js:1-263`; `public/network.css:1-519`; theme bootstrap `public/theme-init.js:1-8`). Legacy UI is older and mixes inline CSS, generated utility CSS, inline handlers and hardcoded values (`public/index.html:20-104,205-257`). They do not share a visual system. Chromium suite rendered 360/768/1280 in both themes, no horizontal overflow, and passed serious/critical axe assertions. This is not screen-reader certification. Legacy keyboard flows are tested; no new comprehensive axe report for legacy created in this audit. Legacy CSP allows inline event handlers (`public/index.html:5-7`). Loading/empty/error states exist; suite forces venue/match failures. Test data is visibly labeled in Beacon demo; no profile/settings. Saved searches have APIs but no obvious full screen. Dead controls were not exhaustively enumerated.

## 7. Security and reliability

- Passwords: bcrypt; min 12 chars, max 72 bytes; auth rate limits by account and transport peer. Seven-day HS256 cookie; HttpOnly, SameSite=Lax, Secure in production (`src/routes/auth.ts:15-41,57-135`; `src/services/auth.ts:20-59`). Logout clears cookie, not copied token revocation. No password reset, email verification, institutional SSO, or proof the signup address belongs to a student (`src/routes/auth.ts:15-20,71-75`).
- Authorization checks exist for owner/staff private location and claim review. Staff permission is universal in `can()` (`src/domain/authorization.ts:29-38`). Any signed-in user can see every qualifying campus match pair and invoke global rescore (`src/routes/items.ts:200-267`). Payloads are public-side sanitized, but cross-account match scope needs an explicit policy decision.
- Public report projection excludes private proof/location/images; however `verifyPrompt` is in public projection and can hint at the secret (`src/routes/items.ts:87-117`). Claim owner/staff receives incoming proof and private answer; approved claimant receives poster email (`src/routes/claims.ts:135-195`). Beacon report view strips answer hash/raw photo/image feature (`src/network/store.ts:107`).
- Most SQL is parameterized through Drizzle/libSQL args. Beacon and legacy render HTML with escape helpers (`public/network.js:3`; `public/app.js:76`); no penetration test. Legacy inline handlers require CSP `script-src-attr 'unsafe-inline'`, increasing XSS surface if unsafe HTML is introduced (`public/index.html:5-7`).
- No CORS middleware. Common nosniff/referrer/frame headers, prod HSTS, API no-store. Production mutation check rejects mismatched Origin and cross-site fetch but allows missing Origin (`src/app.ts:34-50`). SameSite helps but is not strict origin enforcement.
- Uploads are bounded/decoded/re-encoded; no malware scanner or OCR/PII classifier. Blur depends on selected sensitive category/flag (`src/services/media.ts:20-83`; `src/routes/items.ts:373-417`). Production base64 media in DB can inflate rows and traffic.
- `.env` exists locally and is gitignored; not read or included (`.gitignore:1-9`). `.env.example` has names/placeholders. Full Git history secret scan is **UNKNOWN**. Source contains a development JWT fallback at `src/config.ts:11`; production validation rejects it. Seeded demo-account literals exist at `src/db/init.ts:503-530` and `src/db/showcase.ts:118`; no credential values are repeated here.
- Transactional claims, unique-winner constraints, pickup encryption and media cleanup exist; no hosted logs/load test. Provider and email are synchronous request work.

## 8. Deployment

Vercel config serves `public/`, rewrites `/api/*` to `api/index.js`, sets max function duration 30 sec (`vercel.json:1-13`; `api/hono.ts:1-3`). Render blueprint declares free Node plan, `npm ci --include=dev && npm run build`, `npm start`, health path and DB media (`render.yaml:1-37`). Main `build` creates `dist/server.js`; Vercel has separate bundle script (`package.json:6-12`).

These are recipes, not deployment evidence. Active Vercel/Render service, database connectivity, public HTTPS, cold start/sleep/quota, durable media, backup/restore, SMTP/model quota and redeploy handover are **UNKNOWN / untested**. Render free plan is declared but current live host limits not checked against an account. Synchronous providers may approach Vercel 30-second function limit.

## 9. Code quality

Good separation into AI/DB/domain/network/routes/services and broad tests: 227 passed plus browser suites. No lint script in `package.json:6-28`; typecheck/design checks exist. README explains two apps but AI language can overstate the actual lexical fallback/no-image primary matcher (`README.md:1-13,58-60`).

| High-maintenance file | Reason |
|---|---|
| `public/app.js` (1506 lines) | monolithic UI state/render/actions/API wiring |
| `public/network.js` (521) | second large controller/template renderer |
| `src/network/routes.ts` (506) | multiple lifecycles and dense raw SQL/API logic |
| `src/routes/items.ts` (477) | feed, matcher, persistence, alerts, projection and edits co-located |
| `src/ai/matcher.ts` (444) | large handwritten rule engine, weights and thresholds |
| `src/db/init.ts` (634) | DDL, startup keys, seed and migration logic interleaved |
| `public/index.html` (595) | markup, inline style and event handlers in one document |
| `public/network.css` (519) | large stylesheet separate from legacy visual system |
| `src/routes/claims.ts` (316) | multi-entity transactions and PII response mapping in handlers |
| `public/vendor/scene.js` (596 KB) | generated Three.js bundle; lazy loading limits initial cost |

Primary maintenance risk is two product surfaces, separate recovery data/flows and separate matching systems. Synthetic tests do not establish field accuracy, adoption or deployment reliability.

## 10. Prioritized problem list

| # | Problem | Severity | Files/area | Direction |
|---:|---|---|---|---|
| 1 | Generic or conflicting same-kind descriptions can score 98/100; false lead trust risk. | **Blocker for trust** | `src/ai/matcher.ts:292-405` | Calibrate against independent campus cases; penalize generic text and catch part-aware contradictions. |
| 2 | Any signed-in account gets global match pairs; any signed-in account can globally rescore. | **High** | `src/routes/items.ts:200-267` | Scope to pair owners or document intended discovery; make rescore privileged/job-controlled. |
| 3 | No identity verification or account recovery. | **High** | `src/routes/auth.ts:15-20,57-103` | Add simple institutional verification/recovery without complicating student UX. |
| 4 | Hosting is configuration only; durable DB/cold start/backup/quota not proven. | **High** | `render.yaml`; `vercel.json`; `src/config.ts:18-37` | Rehearse chosen free cloud target, persistence, restore and cross-redeploy return. |
| 5 | Matching scan is synchronous and all-pairs per report. | **High** | `src/routes/items.ts:425-463` | Measure at expected campus scale; add candidate shortlist/index before complexity grows. |
| 6 | Missing profile and dedicated admin; saved-search UX incomplete. | **Medium** | `public/index.html`; auth/watchlist routes | Add small user settings/admin workflows and visible saved searches. |
| 7 | No pagination; full-table filtering and activity reads. | **Medium** | item/claim routes | Add cursor pagination and query-aligned indexes. |
| 8 | Email best-effort; no queue/retry; preferences may not apply consistently. | **Medium** | email/item/claim routes | Apply prefs consistently and surface delivery state; add simple durable outbox if needed. |
| 9 | Legacy and Beacon feel like separate products and data is split. | **Medium** | both public apps | Unify entry/navigation and explain record boundaries; preserve both feature sets. |
| 10 | `verifyPrompt` may leak clues; blur is selection-dependent. | **Medium** | `src/routes/items.ts:87-117`; media | Remove prompt from public projection; privacy-first defaults and tests. |
| 11 | Captures/demo rows can look like live campus activity. | **Low** | screenshot/demo surfaces | Clean presentation environment and consistent demo labels. |

## 11. Quick wins

1. Label scores as ranking/similarity, never ownership confidence.
2. Penalize generic “same wallet” and missed body/part color contradictions.
3. Scope campus match dashboard to relevant owners; restrict global rescore.
4. Remove `verifyPrompt` from public report projection and test serialization.
5. Explain campus app vs Beacon and where reports are stored.
6. Add a minimal profile/preferences and account recovery flow.
7. Make saved-search/watchlist APIs visible in a simple student UI.
8. Add pagination/indexes after measuring actual query plans.
9. Display current provider/fallback and bounded failure messaging.
10. Prepare a clean demo DB with obvious demo banner; remove test toasts from showcase captures.

These retain planned functionality and avoid adding another stack.

## 12. Key source files

Full source snapshots are in [PROJECT_AUDIT_part2.md](PROJECT_AUDIT_part2.md) and [PROJECT_AUDIT_part3.md](PROJECT_AUDIT_part3.md), in that order. Fifteen files are included; development credential-like literals are redacted. These are audit snapshots, not code changes.

## 10-line executive summary

1. **Functionality: 7/10** — Both surfaces implement reports, matching, claims, review and handover; profile/admin UX and unified data remain absent.
2. **AI quality: 4/10** — Text and bilingual rules work, but generic inputs can receive 98/100; field accuracy is UNKNOWN and primary image AI is absent.
3. **UI/UX: 7/10** — Beacon is coherent, responsive and tokenized; the older app and split navigation make the total product inconsistent.
4. **Security: 6/10** — Sessions, rate limits, private projections, upload bounds and claim constraints exist; identity/recovery and scope choices need work.
5. **Deployment readiness: 4/10** — Vercel/Render templates exist; live deployment, durable DB, cold starts, backup/restore and quotas are unverified.
6. `npm test`: **227/227 passed** after fixing external temp-parent setup; Firefox browser suite passed.
7. Chromium Beacon suite passed responsive/error/motion/performance checks; its optional Browser Use substep failed with unresolved harness traceback.
8. Typecheck and build passed; build only warned that Browserslist data is old.
9. Screenshots are in `audit_screenshots/`; tests used disposable DBs and no external model APIs.
10. This is a strong local/demo prototype, not field-validated or deployment-proven; heuristic scores should not imply ownership confidence.
