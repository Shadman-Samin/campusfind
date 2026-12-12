# Deployment

Use Node.js 20.9 or newer (CI uses Node 24). Install locked dependencies with `npm ci`. The build commands regenerate the local 3D bundle and check design budgets.

## Required configuration

Start with the variable names in [`.env.example`](../.env.example). Configure production values in the host's secret store:

| Setting | Value |
| --- | --- |
| `APP_URL` | Exact public HTTPS origin, with no path. Browser writes require this origin. |
| `JWT_SECRET` | Random 32-byte key encoded as 64 hexadecimal characters. |
| `HANDOVER_KEY` | A different random 32-byte hex key. Keep it with the database; outstanding pickup codes depend on it. |
| `DATABASE_URL` | Durable managed `libsql://` or HTTPS database URL; self-hosted Node can instead use an absolute `file:///` path on a persistent volume. |
| `DATABASE_AUTH_TOKEN` | Required for a remote database. |
| `STORAGE_MODE` | `db` in production, so report media persists with the database. |
| `AI_PROVIDER` | `lexical` requires no model service or download. Other providers need their runtime or API configuration. |

Generate each key separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep both keys persistent across redeployments. `npm start` always selects production configuration and refuses development secrets or seeded local demo databases.

`DEMO_MODE=true` is local only and is rejected in production. `SHOWCASE_MODE=true` explicitly provisions the public demo accounts, including the staff desk, without replacing existing accounts or reports; use it only on a demonstration deployment. SMTP settings and institutional email-domain restrictions are optional.

## Hosts

- **Node:** Run `npm run build`, then `npm start` with the configuration above. Deliver `dist/`, `public/`, `package.json`, `package-lock.json` and installed runtime dependencies.
- **Docker:** Run `docker build -t campusfind .`. Supply the required environment to the container. For SQLite, mount a persistent volume at `/app/data` and use `DATABASE_URL=file:///app/data/campusfind.db`; publish container port 3000 behind HTTPS.
- **Render:** `render.yaml` defines the build, start command, health check and environment names. Set its secret values and use managed libSQL.
- **Vercel:** `vercel.json` runs `npm run build && npm run build:vercel`, serves `public/`, and routes `/api/*` to the tracked `/api/entry` function. Its internal query parameter restores the original API path before calling the generated Hono bundle in `api/index.js`; query filters, request bodies and cookies are preserved. The build also copies demo artwork to `api/photos/`. Use managed libSQL and redeploy after environment changes. Run `npm run build:vercel && npm run test:vercel` to verify the artifact against a disposable production database, including reports, all six places and the three showcase logins.

The readiness endpoint is `/api/health`. Before promoting a deployment, verify readiness, sign-in from its configured HTTPS origin, masked uploads, and a handover across a restart. Exercise cloud AI and SMTP separately when enabled.

## Backups and recovery

Take a consistent database/provider snapshot before migration. For SQLite, use its backup mechanism or stop writers and account for WAL state. Store matching keys and any legacy disk uploads securely with the backup; never commit these files or place them in `public/`.

Practice restoration on a disposable copy. Development/demo databases cannot be promoted as production databases. Startup also refuses unresolved legacy disk media references; preserve both the private original and masked public derivative during migration.

Changing `JWT_SECRET` invalidates sessions. Replacing `HANDOVER_KEY` requires a tested rekey procedure for the pinned key fingerprint and outstanding encrypted approvals. Roll back the artifact, database snapshot and matching key together.
