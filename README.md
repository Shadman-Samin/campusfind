# CampusFind — University AI Lost & Found

CampusFind helps students compare lost and found reports in English, বাংলা, and Banglish. The matcher suggests leads using public details; a finder or campus desk reviews private ownership proof and confirms the return with a six-digit pickup code.

**Presenting CampusFind?** Run `npm run demo` after installation and open **http://localhost:3001/network.html** for Beacon, the place-first recovery network. Real API scenarios cover Metro, authority, hybrid, sightings and competing claims. Farmgate adds a lazy local 3D venue with equivalent SVG/list activity. Run `npm run demo:check`; see [the script](docs/DEMO_SCRIPT.md), [status](docs/IMPLEMENTED_VS_SIMULATED.md), [verification](docs/TESTING.md) and [performance](docs/PERFORMANCE.md). Final checks and visual evidence are recorded in [the recovery delivery](docs/RECOVERY_DELIVERY.md). The preserved campus app remains at `/index.html`.

## Stack

- **Backend:** Hono + TypeScript + Zod
- **Database:** Drizzle ORM + libSQL (`@libsql/client`) — zero-setup SQLite locally, Turso in cloud/Vercel
- **AI Matching Engine:** Pluggable `EmbeddingProvider` (Gemini Embeddings / OpenAI Embeddings / local `@huggingface/transformers` ONNX / built-in cross-lingual fallback) + hybrid multi-signal scoring (semantic text + campus zone + category + time decay)
- **Media Privacy:** Sharp server-side Gaussian blur masking for sensitive items (ID cards, NIDs, bank cards)
- **Frontend:** Vanilla JavaScript, local Beacon tokens/fonts/icons, lazy Three.js venue; preserved Tailwind campus interface

## Quick Start (Local)

```bash
npm ci
npm run dev
```

Open **http://localhost:3000**.

Local development initializes `./data/campusfind.db` without inserting demo accounts by default. `DEMO_MODE=true` explicitly enables local seed accounts and the isolated presenter routes. It is prohibited in production. `.env.example` lists optional local settings. For a presentation or acceptance test, use the isolated showcase instead of the development database.

Use Node.js **20.9 or newer**. The app and local Transformers provider share one Sharp version to avoid native image-library conflicts.

## University Showcase

Run `npm run demo` and open `http://localhost:3001`. Each launch creates a **new** temporary database with 13 reports and three claim checkpoints; it never resets a previous run. `npm run demo -- --prepare-only` prepares the fixtures and exits without opening a port. The default uses the system temp directory; an existing local directory can be selected with `CAMPUSFIND_TEST_TMP`.

Use separate browser profiles for the student and finder. The wallet pair is ready for a new claim, the keys await proof review, the ID pickup needs renewal, and the backpack is already returned. Only the claimant sees an active pickup code. Stop the showcase with Ctrl+C.

## Workflow Verification

```bash
npm test
npm run test:local
npm run test:browser
npm run test:browser:local
npm run typecheck
npm run build
npm run test:production
npm run test:zones
npm run test:beacon
npm run check:design
npm audit
```

`npm test` covers matching, showcase, media, migration, claims, and production controls on disposable databases. `npm run test:local` verifies real local embeddings and image sanitization in the same process; it requires the optional Transformers package and may download the model on first use. `test:production` starts the built artifact twice with the same temporary database and keys and finishes an approved pickup after restart.

The browser commands own a disposable loopback server for the full Firefox workflow: lexical by default or ONNX with `test:browser:local`. They reuse an existing Playwright installation (set `NODE_PATH` to its `node_modules` directory when necessary); do not launch `tests/serve-browser.ts` manually.

Claims now link one claimant-owned LOST report to one FOUND report. Approval generates a pickup code valid for 24 hours; five incorrect attempts lock it until the finder renews it. Successful pickup resolves both reports. Match dismissals are personal to the signed-in user.

Owners can edit a report for a fixed window after posting (3 hours by default, configurable with `REPORT_EDIT_WINDOW_HOURS`; `0` disables editing). Editing is locked once a claim exists or the report leaves `OPEN`. The report type cannot be changed. On save, the server re-embeds the report, refreshes existing match scores, removes suggestions that fell below the publish threshold, and adds newly qualifying ones; dismissals are preserved for pairs that remain. Match alerts are not replayed on edit.

The dashboard compares shared, differently worded, and missing public details. Unspecified zone, category, and occurrence time earn no points. A published suggestion need not generate an alert: only a sufficiently distinct first candidate with corroborating public text is eligible. Check **Matches → My reports** even if the inbox is empty. Report photos and private proof never contribute to a score.

See the [workflow report](docs/phase12-readiness.md), [matching evaluation](docs/phase34-readiness.md), and [production runbook and verification](docs/phase5-readiness.md). Matching scores are rankings, not ownership probabilities. Photos do not participate in matching. `npm run build` also compiles the existing Tailwind utilities into `public/utilities.css`; use `npm run build:css` after changing frontend utility classes.

### Local Demo Accounts (Password: `demo1234`)
- **Student:** `student@diu.edu.bd`
- **Finder:** `finder@diu.edu.bd`
- **Campus Security Desk (Staff):** `desk@diu.edu.bd`

## Production

`npm run build` followed by `npm start` runs the production artifact. It will **not** start with development secrets or seed accounts. Set the public HTTPS `APP_URL`, two different random 64-hex keys (`JWT_SECRET` and `HANDOVER_KEY`), and an explicit durable `DATABASE_URL`. Supply `DATABASE_AUTH_TOKEN` for remote libSQL. Keep secrets in the host secret store, never in `public/`.

On Render and Vercel, use managed libSQL and database-backed media. There is no temporary-file fallback. A self-hosted Node/Docker deployment can use `file:///app/data/campusfind.db` on a persistent volume behind HTTPS. The server's readiness endpoint is `/api/health`. See the [release runbook](docs/phase5-readiness.md) before cutover, for backups, key handling, and what has and has not been tested on a host.
