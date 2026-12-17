<p align="center">
  <img src="docs/readme/banner.svg" alt="CampusFind: one less thing missing. Public details, private proof, human decisions." width="1200" />
</p>

<h1 align="center">CampusFind</h1>

<p align="center">
  <strong>A familiar detail. A possible match. A way back to what's yours.</strong><br />
  AI-assisted lost and found for campus communities in Bangladesh.<br />
  Report in English, বাংলা, or Banglish. Verify ownership privately. Complete the return together.
</p>

<p align="center">
  <a href="https://campus-findiu.vercel.app/"><img src="https://img.shields.io/badge/Open_Web_App-164D3D?style=for-the-badge" alt="Open the CampusFind web app" /></a>
  <a href="#try-it-locally"><img src="https://img.shields.io/badge/Run_Local_Demo-A93A12?style=for-the-badge" alt="Run the local demonstration" /></a>
  <a href="https://docs.google.com/presentation/d/1IHC_OxwvUWVTRjvW1-K3JPl_tNg9FvH_/edit?usp=sharing&ouid=118077374077551636387&rtpof=true&sd=true" target="_blank" rel="noopener"><img src="https://img.shields.io/badge/Presentation_Slide-12262B?style=for-the-badge" alt="Open the presentation slide" /></a>
</p>

<p align="center">
  <a href="#features">Features</a> &middot;
  <a href="#a-report-to-a-return">How it works</a> &middot;
  <a href="#matching-and-ai">Matching &amp; AI</a> &middot;
  <a href="#for-developers">Developer setup</a> &middot;
  <a href="#deployment">Deployment</a> &middot;
  <a href="#project-resources">Documentation</a>
</p>

## A report to a return

A lost backpack and a found backpack often describe the same thing in different words, languages, or places. CampusFind brings those reports into one workflow, from the first public clue to a confirmed handover.

1. **Leave a signal.** Publish a lost or found report with a description, place, time, and photos. Keep identifying details private.
2. **Follow a lead.** Search across languages or compare possible matches with shared details, differences, and an explanation of the ranking.
3. **Show it's yours.** Link your lost report to a found report and answer a private ownership question. The finder or campus desk reviews the proof.
4. **Bring it home.** After approval, meet safely and use the claimant's six-digit pickup code to confirm the handover. Both reports become **Returned**.

<p align="center">
  <a href="https://campus-findiu.vercel.app/"><img src="docs/readme/web-preview.png" alt="CampusFind home page with place search, lost and found actions, and public reports from a local demonstration" width="1100" /></a>
</p>

<p align="center"><sub>Captured from the local demonstration. Reports, people, counts, and circumstances shown are sample data.</sub></p>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 / Report with context</h3>
      <p>A four-step wizard combines public descriptions, place and time, photos, private identifying details, and a possible-match preview. Public drafts survive refresh within the same account session.</p>
      <a href="https://campus-findiu.vercel.app/#report">Report an item &rarr;</a>
    </td>
    <td width="50%" valign="top">
      <h3>02 / Compare across languages</h3>
      <p>English, Bangla, and Banglish search and matching combine text with place, category, and time. Compare public evidence before starting a claim; a ranking never establishes ownership.</p>
      <a href="https://campus-findiu.vercel.app/#matches">Explore possible matches &rarr;</a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>03 / Start with a place</h3>
      <p>Browse six places through a shared report directory, a 2D map, and optional local 3D scenes. Find nearby public Found reports within 250 m, 500 m, or 1 km, accounting for approximate locations.</p>
      <a href="https://campus-findiu.vercel.app/#places">Explore places &rarr;</a>
    </td>
    <td valign="top">
      <h3>04 / Keep proof private</h3>
      <p>Ownership answers and case messages stay within authorized recovery views. Protected photos are blurred on the server. Only an approved claimant receives the pickup code.</p>
      <a href="https://campus-findiu.vercel.app/#recovery">Open My Recovery &rarr;</a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>05 / Keep track of a lead</h3>
      <p>Save reports and searches, manage notification preferences, share sightings, and coordinate through private case messages. Claim and handover updates remain available in the inbox.</p>
      <a href="https://campus-findiu.vercel.app/#saved">View saved searches &rarr;</a>
    </td>
    <td valign="top">
      <h3>06 / Support the campus desk</h3>
      <p>Staff can review claims, record safe-keeping intake and storage, handle reported concerns, and confirm release. Students and finders use the same report and recovery lifecycle.</p>
      <a href="#privacy-and-recovery">Read the capability boundaries &rarr;</a>
    </td>
  </tr>
</table>

**Made for the everyday workflow:** responsive layouts, light and dark themes, an English/Bangla interface switch, self-hosted fonts, and original object illustrations. The language switch changes interface text and formatting; user-written reports keep their original language. Some server errors and map diagnostics remain in English.

<details>
<summary><strong>See matching and place exploration</strong></summary>

<p align="center">
  <img src="docs/readme/matches-preview.png" alt="Two public backpack reports compared as a strong lead, showing shared category, place, time, and a distinctive detail" width="1000" />
</p>

The comparison uses public demonstration reports. Qualitative lead bands appear first; the numerical ranking is available in a disclosure.

<p align="center">
  <img src="docs/readme/explorer-preview.png" alt="Illustrative DIU 3D scene with report markers and an accompanying area directory" width="1000" />
</p>

The 3D scene is illustrative. The current explorer opens in 2D first; the report directory remains available if maps or graphics fail.

</details>

### Places and people

The catalogue includes **Daffodil International University**, **Farmgate Metro Station**, **Agargaon Metro Station**, **Uttara Center Metro Area**, **Bashundhara City**, and **Dhaka Medical College Hospital**. Library reports roll into DIU. These are listed community locations; inclusion does not imply a partnership or a surveyed floor plan.

| Participant | What they can do |
|---|---|
| Visitor | Browse public reports and places, search for clues, and inspect shared map locations. |
| Signed-in student / finder | Publish reports, see matches involving their own reports, submit or review relevant claims, coordinate a recovery, and save searches. |
| Staff | Review cases across reports, manage safe keeping and concerns, and assist with handover. |

“Finder” describes a person's role in a recovery; the account roles are `student` and `staff`. Institutional email restrictions are optional and do not verify a person's identity.

## Try it locally

Use **Node.js 20.9+** and npm; the CI workflow uses Node 24. From a clone of this repository:

```sh
git clone https://github.com/Shadman-Samin/campusfind.git
cd campusfind
npm ci
npm run demo
```

Open **http://localhost:3001/**. No API key or model download is needed for the default lexical demonstration. Every launch creates a **new disposable database with 120 curated reports** across the six places, without resetting a previous run or using the ordinary development database. Stop it with **Ctrl+C**.

| Demo account | Email | Password |
|---|---|---|
| Student | `student@diu.edu.bd` | `demo1234` |
| Finder | `finder@diu.edu.bd` | `demo1234` |
| Campus desk · staff | `desk@diu.edu.bd` | `demo1234` |

Use separate browser profiles for student and finder. Start with the **open grey canvas backpack pair at Farmgate** for the complete claim-to-return story. The **sage-green backpack at Central Library** is a separate, already-returned example. Private identifying details and active pickup codes belong off the shared presentation screen.

The opt-in presenter guide opens with `?present=1` or **Shift+P** when demo accounts are enabled. Its steps guide the narrative; ownership review and handover remain ordinary user actions. For a short presentation, show Reports → Matches → the private claim in the student window → approval in the finder window → code handover → Returned. Finish with Places and the optional 3D explorer.

<details>
<summary><strong>Demo options and local ONNX embeddings</strong></summary>

Prepare fixtures without starting a server:

```sh
npm run demo -- --prepare-only
```

Set `CAMPUSFIND_DEMO_PORT` to change the presentation port; `3000` is reserved for ordinary development. `CAMPUSFIND_TEST_TMP` selects the parent directory for fresh temporary databases.

To use local multilingual embeddings, run in Windows PowerShell:

```powershell
$env:AI_PROVIDER = 'local'
npm run demo
```

This requires the optional `@huggingface/transformers` package. First use may download the model; later launches reuse its cache. Before presenting neural inference, check **http://localhost:3001/api/health** for `aiProvider: "local-onnx"` and `aiStatus: "ready"`. Set `$env:AI_PROVIDER = 'lexical'` to return to the deterministic demo.

The 2D OpenStreetMap basemap needs network access independently of the matcher. Model downloads and cloud embedding modes also need a connection.

</details>

## Matching and AI

CampusFind ranks leads with a hybrid matcher in [src/ai/matcher.ts](src/ai/matcher.ts). Public text is compared across English, Bangla, and Banglish; optional embeddings supplement the built-in concept and token comparison.

| Signal | Base weight | What it contributes |
|---|---:|---|
| Text | 58% | Description similarity, cross-language concepts, and distinctive details. |
| Zone | 18% | Agreement between specified report zones. |
| Category | 14% | Agreement between specified item categories. |
| Time | 10% | Proximity of the reported occurrence times. |

The weights are a starting point: contradiction checks, distinctive-detail boosts, and weak-text guards also affect the result. Missing zone, category, or time earns no points. Metadata alone cannot create a suggestion. **Photos and private ownership proof do not contribute to the campus matching score.**

Published suggestions require a score of at least **55**. An alert additionally needs corroborating public details and a lead of at least **10 points** over the runner-up. A suggestion can therefore appear in **Matches** without generating an inbox alert. Scores are uncalibrated ranking signals, not ownership probabilities or real-world accuracy measurements.

<details>
<summary><strong>Provider modes, fallbacks, and evaluation</strong></summary>

| `AI_PROVIDER` | Implementation | Requirement |
|---|---|---|
| `lexical` | Built-in cross-language concepts and token matching. | No external model or API key. |
| `local` | Quantized `Xenova/paraphrase-multilingual-MiniLM-L12-v2` through Transformers.js / ONNX. | Optional Transformers runtime and a downloaded model. |
| `openai` | OpenAI embedding adapter. | `OPENAI_API_KEY`. |
| `gemini` | Gemini embedding adapter. | `GEMINI_API_KEY`. |
| `auto` | Uses a configured Gemini key, then an OpenAI key; otherwise tries local ONNX outside Vercel and lexical on Vercel. | General development default; the disposable demo explicitly defaults to lexical. |

If usable embeddings are unavailable, scoring falls back to lexical comparison. `/api/health` reports the selected provider and its runtime state; a configured cloud adapter alone does not establish successful inference. Provider configuration lives in [src/ai/provider.ts](src/ai/provider.ts).

The campus evaluation CLI uses synthetic fixtures and writes a new report to the requested path:

```sh
npm run eval:matching -- --provider lexical --out matching-lexical.json
npm run eval:matching -- --provider lexical --challenge tests/fixtures/showcase-challenge.json --out matching-challenge.json
```

Use `--provider local` for the optional ONNX evaluation. Choose a new output filename for each run; existing outputs are not overwritten. The [evaluation script](scripts/eval-matching.ts) defines metrics and records failures against the [frozen corpus](tests/fixtures/matching-eval.json) and [showcase challenge](tests/fixtures/showcase-challenge.json). These synthetic checks do not establish field accuracy.

The separate compatibility `/api/network` service has its own lexical/structured/photo-fingerprint matcher. Its benchmark does not measure the unified app's campus matcher; `npm run eval:network` evaluates that separate service. Historical network-only reports are not automatically migrated or synchronized into campus reports.

</details>

## Privacy and recovery

The workflow separates public discovery from private ownership review. Report cards, maps, and match explanations expose public clues; authorized recovery views handle proof and coordination.

| Boundary | Implemented behavior |
|---|---|
| Ownership | A claim links the claimant's own LOST report to a FOUND report. A finder or staff member reviews the private proof before approval. |
| Pickup | A six-digit code is visible only to the approved claimant. It expires after 24 hours; five wrong attempts lock it until renewal. Successful handover clears the code and returns both reports in a transaction. |
| Code storage | Pickup codes are sealed with AES-256-GCM and bound to the claim. This does not imply encryption of every private field. |
| Media | Sharp re-encodes uploads and applies server-side blur to protected public images. ID Card, NID, and Bank Card categories force protection. JPEG, PNG, and WebP uploads support up to five photos, totaling at most 4 MiB. |
| Location | Hidden pins are excluded. Shared approximate areas remain approximate; nearby search accounts for their uncertainty. Scene coordinates are never geographic coordinates. |
| Sessions | Password hashing, HttpOnly session cookies, database-backed authentication limits, and authorization checks protect account actions. Production adds Secure cookies, HTTPS requirements, and origin checks. |
| Browser storage | Public drafts are account-scoped. Photos, private proof, and pickup codes are excluded from draft storage. |

Report owners can edit an **OPEN** report for **three hours** by default, until any claim exists. Editing refreshes embeddings and qualifying matches while preserving dismissals for surviving pairs; it does not replay match alerts. Set `REPORT_EDIT_WINDOW_HOURS=0` to disable editing.

The current product does not include institutional identity verification, account recovery, semantic image recognition, or a durable email retry queue. Sensitive-image masking is not OCR-based detection. The 2D basemap depends on OpenStreetMap tile availability; browser checks substitute tile images and do not verify the live tile service.

## For developers

### Local development

```sh
npm ci
npm run dev
```

Open **http://localhost:3000/**. The server initializes and migrates `data/campusfind.db` automatically. Ordinary development inserts no demo accounts by default; register an account or use the isolated demo above.

Create an optional `.env` from [.env.example](.env.example) to select a matcher, restrict registration, or enable mail: `cp .env.example .env` in a POSIX shell or `Copy-Item .env.example .env` in PowerShell. Set `AI_PROVIDER=lexical` for predictable development without model downloads. Environment files and credentials stay outside Git and `public/`. Install from the committed lockfile on each device; do not copy `node_modules`, local databases, uploads, or model caches between checkouts. The dev, demo, browser, and build commands regenerate the 3D bundle, so compiled output does not need to be copied or committed.

<details>
<summary><strong>Configuration reference</strong></summary>

| Setting | Purpose / default |
|---|---|
| `PORT`, `APP_URL` | Development port `3000` and origin `http://localhost:3000`. Production requires the exact public HTTPS origin, without a path. |
| `DATABASE_URL` | Local default `file:./data/campusfind.db`; use durable remote libSQL for managed hosts. |
| `DATABASE_AUTH_TOKEN` | Required for remote libSQL. |
| `JWT_SECRET`, `HANDOVER_KEY` | Development defaults are local-only. Production requires two different random 64-hex keys. Preserve the handover key with its database. |
| `AI_PROVIDER` | `auto`, `lexical`, `local`, `openai`, or `gemini`; see provider modes above. |
| `OPENAI_API_KEY`, `GEMINI_API_KEY` | Optional credentials for the matching provider; server-side only. |
| `STORAGE_MODE` | `auto` selects disk locally and database media in production. Production requires `db`. |
| `REPORT_EDIT_WINDOW_HOURS` | Nonnegative integer; default `3`, or `0` to disable report edits. |
| `ALLOWED_EMAIL_DOMAIN` | Optional registration restriction. Blank permits any domain; this does not provide mailbox verification or SSO. |
| `SMTP_*` | Host, port, user, password, and sender for optional best-effort email. Without credentials, updates remain in-app. |
| `DEMO_MODE` | Explicit local demo controls; prohibited in production. Prefer `npm run demo` for isolated fixtures. |
| `SHOWCASE_MODE` | Explicit production demonstration accounts and presenter guide; actions use the deployment's durable database. |

</details>

<details>
<summary><strong>Architecture, stack, and repository map</strong></summary>

```mermaid
flowchart LR
  UI["Browser · ES modules"] --> API["Hono API · TypeScript + Zod"]
  API --> DB["Drizzle · SQLite / remote libSQL"]
  API --> MATCH["Hybrid matcher"]
  MATCH --> PROVIDER["Lexical / local ONNX / cloud embeddings"]
  API --> MEDIA["Sharp · protected media"]
  API --> CLAIM["Private review + pickup handover"]
  CLAIM --> DB
  UI --> MAP["2D Leaflet / lazy Three.js"]
```

| Layer | Technology |
|---|---|
| Interface | Vanilla JavaScript ES modules, semantic HTML, hand-written CSS, local Latin/Bengali fonts, SVG illustrations. |
| API | Hono, TypeScript, and Zod; shared application for Node and Vercel. |
| Persistence | Drizzle ORM with `@libsql/client`; SQLite locally or managed libSQL such as Turso. |
| Matching | Cross-language lexical rules with pluggable local or cloud embeddings. |
| Media and security | Sharp, bcrypt, JOSE session tokens, and Node cryptography. |
| Maps and scenes | Bundled Leaflet with OpenStreetMap tiles; Three.js loaded on demand for 3D. |
| Tooling | npm, tsx, esbuild, Node test runner, Playwright, and axe. |

| Path | Responsibility |
|---|---|
| [public/](public/) | Shipped interface, styles, local fonts, art, maps, and scenes. |
| [public/js/](public/js/) | Router, report wizard, recovery, account views, and translations. |
| [src/app.ts](src/app.ts) | Shared application, middleware, route registration, and readiness endpoint. |
| [src/routes/](src/routes/) | Authentication, reports, claims, notifications, watchlists, and UI adapters. |
| [src/ai/](src/ai/) | Bangla/Banglish normalization, embedding providers, and campus matching. |
| [src/services/](src/services/) | Authorization helpers, media, location privacy, mail, and pickup codes. |
| [src/db/](src/db/) | Schema, migrations, initialization, and isolated demo fixtures. |
| [src/network/](src/network/) | Separate compatibility network service and place catalogue. |
| [api/entry.ts](api/entry.ts) | Vercel entry point that restores rewritten API paths for the bundled Hono application. |
| [tests/](tests/) and [scripts/](scripts/) | Regression runners, fixtures, evaluation, builds, and design checks. |
| [docs/](docs/) | Maintained architecture, design, map provenance, deployment guidance, and README visuals. |

The campus report is the system of record. `/api/ui` adapts those same report IDs into places, maps, and recovery views. `/index.html` and `/network.html` lead to the unified application. CSS has no Tailwind compilation step. Both build commands regenerate the lazy 3D bundle and run design checks first.

</details>

<details>
<summary><strong>API orientation</strong></summary>

| Route family | Responsibility |
|---|---|
| `GET /api/health` | Database readiness, selected AI provider/status, mail status, and upload limits. |
| `/api/auth` | Registration, login/logout, current session, and profile. |
| `/api/items` | Public reports, posting/editing, match preview, personal match listing, and rescoring. |
| `/api/claims` | Claim submission, private activity/review, and completed handover. |
| `/api/ui` | Places, nearby public findings, case messages, sightings, concerns, and custody. |
| `/api/notifications` | Inbox, read state, and preferences. |
| `/api/watchlists` | Saved reports and searches. |

Protected routes use the session cookie and check report ownership, case participation, or staff access. Match listing and rescoring are limited to pairs involving the current user's reports, except staff. The [route implementations](src/routes/) and [workflow tests](tests/workflow.test.ts) are the detailed contract.

</details>

### Verification

| Command | Coverage / prerequisite |
|---|---|
| `npm test` | Matching, reports, claims, privacy, media, migrations, fixtures, and production controls on disposable databases. |
| `npm run typecheck` | TypeScript checks. |
| `npm run build` | Node artifact, lazy 3D bundle, and design checks. |
| `npm run build:vercel` | Vercel API bundle, lazy 3D bundle, and design checks. |
| `npm run test:vercel` | Built Vercel entry, reports, places, query filters and showcase sessions on a disposable production database. |
| `npm run test:production` | Built artifact restart with the same temporary database/keys, followed by approved pickup. Run after `npm run build`. |
| `npm run test:browser` | Chromium and Firefox recovery workflows, with the route/theme gallery and accessibility checks in Chromium. |
| `npm run test:local` | Real local embeddings and image processing; optional ONNX runtime/model required. |
| `npm run test:browser:local` | Browser recovery using local ONNX embeddings. |
| `npm run test:zones` | Place/zone regression checks. |
| `npm run check:design` | Theme contrast, local asset graph, and asset budgets. |
| `npm audit --audit-level=high` | Dependency audit; also part of CI. |

Install browser binaries once with `npx playwright install chromium firefox`. Each browser command runs in the foreground and owns its disposable server, database, and shutdown. **Do not launch `tests/serve-browser.ts` manually or keep it alive across commands.** `test:beacon` is retained as a compatibility command for the unified runner.

Tests must never use `data/campusfind.db`. Parallel runs require distinct `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT`, disposable `DATABASE_URL`, and any screenshot/metrics output locations. The committed [CI workflow](.github/workflows/ci.yml) defines the automated release checks; generated screenshots and metrics are local evidence, not committed release guarantees.

## Deployment

Build with `npm run build`, then run `npm start` after setting production configuration. Startup rejects development secrets, demo databases, and unsupported storage settings.

| Target | Configuration |
|---|---|
| Vercel | [vercel.json](vercel.json) builds the static UI and shared API entry. Configure remote libSQL, its auth token, production keys, and the exact public HTTPS origin. Redeploy after changing environment variables. |
| Render | [render.yaml](render.yaml) defines a Node service with `/api/health` readiness. Supply the same production secrets and managed database settings. |
| Self-hosted Node | Use a TLS reverse proxy and durable remote libSQL, or an absolute `file:///app/data/campusfind.db` on a persistent volume. Keep the database outside `public/`. |

Production requires **two different random 64-hex keys** (`JWT_SECRET`, `HANDOVER_KEY`), an explicit durable `DATABASE_URL`, and database-backed media (`STORAGE_MODE=db`). Remote libSQL also requires `DATABASE_AUTH_TOKEN`; file databases are rejected on Render and Vercel. Keep keys in the host secret store and preserve the handover key with the database. See the [deployment runbook](docs/DEPLOYMENT.md) for backup, restart, and key-handling guidance.

Set `APP_URL` to the exact origin visitors use, such as `https://campus-findiu.vercel.app`. A different origin is rejected for production sign-in, registration, and other writes.

For a deployment intended for public demonstrations, `SHOWCASE_MODE=true` provisions missing demo accounts, including the staff desk, without replacing report history. Actions affect the configured durable database. `DEMO_MODE` and local fixture reset/play endpoints remain prohibited in production.

<details>
<summary><strong>Common setup issues</strong></summary>

| Symptom | Check |
|---|---|
| Demo credentials do not work in normal development | Demo accounts are opt-in. Start `npm run demo` and use port `3001`. |
| First local-model request is slow, or matching falls back | Confirm the optional Transformers runtime is installed, allow the initial model download, and inspect `/api/health`. Use `AI_PROVIDER=lexical` when neural inference is unnecessary. |
| A match is visible but no alert arrives | Alerts require distinguishing public evidence and a sufficient margin over the runner-up. Check Matches directly. |
| A pickup code is expired or locked | The finder or staff reviewer renews the pickup code; the claimant then refreshes their recovery view. |
| Production starts with a configuration error | Check HTTPS `APP_URL`, independent keys, durable database/token, and database media storage. A remote database activates production guards even during development. |
| Production writes return an origin error | Match `APP_URL` to the public HTTPS origin, then redeploy. |
| Basemap tiles or 3D graphics are unavailable | Use the companion area/report directory. Map tiles require internet; 3D requires browser graphics support. |

</details>

## Project resources

| Explore | Link |
|---|---|
| Try the application | [CampusFind web app](https://campus-findiu.vercel.app/) |
| Present the recovery story | [Local demo and walkthrough](#try-it-locally) |
| Understand the interface | [UI architecture](docs/UI_ARCHITECTURE.md) and [design system](docs/DESIGN_SYSTEM.md) |
| Review map accuracy and sources | [DIU map provenance](docs/DIU_MAP_ACCURACY.md) |
| Understand matching and evaluate changes | [Matcher](src/ai/matcher.ts), [evaluation CLI](scripts/eval-matching.ts), and [fixture corpus](tests/fixtures/matching-eval.json) |
| Verify the recovery workflow | [Workflow tests](tests/workflow.test.ts) and [browser runner](tests/unified-browser.cjs) |
| Prepare a production release | [Deployment runbook](docs/DEPLOYMENT.md) and [CI workflow](.github/workflows/ci.yml) |

### Contributing and credits

Keep changes scoped, preserve public/private data boundaries, and run the checks relevant to the change. New behavior should include meaningful validation and document its limitations. Use disposable databases for verification and keep private proof, active pickup codes, and credentials out of public assets and screenshots.

Fonts, maps, libraries, artwork, and bundled photos retain their respective licenses. See [interface asset credits](public/CREDITS.md), [demo image attribution](src/db/photos/ATTRIBUTION.md), and [README artwork and preview sources](docs/readme/CREDITS.md). There is currently no root application license file; asset-specific licenses do not license the entire application.

<p align="center"><sub>Made for your campus, with care. &middot; Public details. Private proof. Human decisions.</sub></p>
