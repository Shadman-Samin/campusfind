# CampusFind — University AI Lost & Found

CampusFind helps students compare lost and found reports in English, বাংলা, and Banglish. The matcher suggests leads using public details; a finder or campus desk reviews private ownership proof and confirms the return with a six-digit pickup code.

**Presenting CampusFind?** Run `npm ci`, then `npm run demo`, and open **http://localhost:3001/**. The unified interface includes place-first search, reports, private ownership review, safe handover and a local 3D explorer for all six listed places. DIU includes its library; Uttara Center Metro Area is also available. Each launch creates a new disposable database with 120 curated reports, including a grey canvas backpack at Farmgate. Existing `/index.html` and `/network.html` bookmarks redirect to the same app. See [the demo script](docs/DEMO_SCRIPT.md), [redesign report](docs/UI_REDESIGN_REPORT.md), [UI architecture](docs/UI_ARCHITECTURE.md), and [design system](docs/DESIGN_SYSTEM.md).

## Stack

- **Backend:** Hono + TypeScript + Zod
- **Database:** Drizzle ORM + libSQL (`@libsql/client`) — zero-setup SQLite locally, Turso in cloud/Vercel
- **AI Matching Engine:** Pluggable `EmbeddingProvider` (Gemini Embeddings / OpenAI Embeddings / local `@huggingface/transformers` ONNX / built-in cross-lingual fallback) + hybrid multi-signal scoring (semantic text + campus zone + category + time decay)
- **Media Privacy:** Sharp server-side Gaussian blur masking for sensitive items (ID cards, NIDs, bank cards)
- **Frontend:** Vanilla ES modules, hand-written light/dark CSS, local fonts and original SVG artwork; lazy Three.js venue

## Quick Start (Local)

```bash
npm ci
npm run dev
```

Open **http://localhost:3000**.

Local development initializes `./data/campusfind.db` without inserting demo accounts by default. `DEMO_MODE=true` explicitly enables local seed accounts and the isolated presenter routes. It is prohibited in production. `.env.example` lists optional local settings. For a presentation or acceptance test, use the isolated showcase instead of the development database.

Use Node.js **20.9 or newer**. The app and local Transformers provider share one Sharp version to avoid native image-library conflicts.

## University Showcase

Run `npm run demo` and open `http://localhost:3001`. Each launch creates a **new** temporary database with 120 reports across all six places and three claim checkpoints; it never resets a previous run. `npm run demo -- --prepare-only` prepares the fixtures and exits without opening a port. The default uses the system temp directory; an existing local directory can be selected with `CAMPUSFIND_TEST_TMP`.

The default matcher is lexical and needs no model download or external AI service. For local multilingual ONNX embeddings, use Windows PowerShell:

```powershell
$env:AI_PROVIDER = 'local'
npm run demo
```

This requires the optional Transformers runtime. First use may download the model; later launches reuse its cache. Check `http://localhost:3001/api/health` for `aiProvider: "local-onnx"` and `aiStatus: "ready"` before presenting semantic inference. Set `$env:AI_PROVIDER = 'lexical'` to switch back. The 2D map basemap separately requires network access.

Use separate browser profiles for the student and finder. The **Farmgate grey canvas backpack** is an open lost/found pair prepared for the complete claim-to-return story. The wallet pair offers another new-claim example, the keys await proof review, the ID pickup needs renewal, and the **Central Library sage-green backpack** is already returned. These are separate cases. Only the approved claimant sees an active pickup code. Stop the showcase with Ctrl+C. Follow [the demo script](docs/DEMO_SCRIPT.md); recorded verification and outstanding limitations live in [the final report](docs/UI_REDESIGN_REPORT.md).

## Workflow Verification

```bash
npm test
npm run test:local
npm run test:browser
npm run test:browser:local
npm run typecheck
npm run build
npm run build:vercel
npm run test:production
npm run test:zones
npm run test:beacon
npm run check:design
npm audit
```

`npm test` covers matching, showcase, media, migration, claims, and production controls on disposable databases. `npm run test:local` verifies real local embeddings and image sanitization in the same process; it requires the optional Transformers package and may download the model on first use. `test:production` starts the built artifact twice with the same temporary database and keys and finishes an approved pickup after restart.

The browser commands run the unified recovery workflow in **Chromium and Firefox**: lexical by default or ONNX with `test:browser:local`. Chromium also captures the route/theme gallery and runs accessibility checks. `test:beacon` is retained as a compatibility command for this unified runner. Each foreground command owns its disposable loopback server and database; do not launch `tests/serve-browser.ts` manually or keep a test server alive between commands. Install the matching browsers with `npx playwright install chromium firefox` when needed. If checks run in parallel, give each run distinct `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT` and disposable `DATABASE_URL` values; never use `data/campusfind.db` for a test.

Claims now link one claimant-owned LOST report to one FOUND report. Approval generates a pickup code valid for 24 hours; five incorrect attempts lock it until the finder renews it. Successful pickup resolves both reports. Match dismissals are personal to the signed-in user.

Owners can edit a report for a fixed window after posting (3 hours by default, configurable with `REPORT_EDIT_WINDOW_HOURS`; `0` disables editing). Editing is locked once a claim exists or the report leaves `OPEN`. The report type cannot be changed. On save, the server re-embeds the report, refreshes existing match scores, removes suggestions that fell below the publish threshold, and adds newly qualifying ones; dismissals are preserved for pairs that remain. Match alerts are not replayed on edit.

Matches shows public descriptions, shared or different category/place details, and plain explanations. Qualitative lead bands introduce the comparison; a numerical ranking signal is available in a disclosure and is never ownership proof. Unspecified zone, category, and occurrence time earn no points. A published suggestion need not generate an alert: only a sufficiently distinct first candidate with corroborating public text is eligible. Check **Matches** even if the inbox is empty. Matches and rescoring are limited to pairs involving your reports, except for staff. Report photos and private proof never contribute to the campus score.

See the [workflow report](docs/phase12-readiness.md), [matching evaluation](docs/phase34-readiness.md), and [production runbook and verification](docs/phase5-readiness.md) for earlier backend evidence; the [redesign report](docs/UI_REDESIGN_REPORT.md) records current UI acceptance. The compatibility network API retains its separate lexical/photo-fingerprint matcher; its historical evaluation is not a measurement of the campus matcher used by the unified app. Historical network-only records are not migrated into campus reports. `npm run build` and `npm run build:vercel` first rebuild the local lazy 3D bundle and run design checks. Styles are hand-written in `public/tokens.css`, `base.css`, `components.css`, `pages.css` and `explorer.css`; there is no Tailwind build step.

### Local Demo Accounts (Password: `demo1234`)
- **Student:** `student@diu.edu.bd`
- **Finder:** `finder@diu.edu.bd`
- **Campus Security Desk (Staff):** `desk@diu.edu.bd`

## Production

`npm run build` followed by `npm start` runs the production artifact. It will **not** start with development secrets or seed accounts. Set the public HTTPS `APP_URL`, two different random 64-hex keys (`JWT_SECRET` and `HANDOVER_KEY`), and an explicit durable `DATABASE_URL`. Supply `DATABASE_AUTH_TOKEN` for remote libSQL. Keep secrets in the host secret store, never in `public/`.

On Render and Vercel, use managed libSQL and database-backed media. There is no temporary-file fallback. A self-hosted Node/Docker deployment can use `file:///app/data/campusfind.db` on a persistent volume behind HTTPS. The server's readiness endpoint is `/api/health`. See the [release runbook](docs/phase5-readiness.md) before cutover, for backups, key handling, and what has and has not been tested on a host.

For the public showcase, set `SHOWCASE_MODE=true` to enable the three accounts above (password `demo1234`) and the presentation guide. The setting creates missing showcase accounts without replacing existing accounts or report history. The desk account has staff access, so enable this only on a deployment intended for public demonstrations. `DEMO_MODE` remains local-only; production reset endpoints and fixture seeding stay disabled. Set `APP_URL` to the exact HTTPS address visitors use (currently `https://campus-findiu.vercel.app`) and redeploy after changing Vercel environment variables; a different origin is rejected for sign-in, registration and other writes. The two default production aliases redirect to this address through Vercel's project domain settings.
