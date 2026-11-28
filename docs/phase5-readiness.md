# Phase 5: Release Runbook and Verification

**Disposition:** the November 26 local release included a clean install, build, restart and two-user handover on Windows (Node 24.16.0, npm 11.13.0). The November 28 showcase merge was rechecked locally as recorded below. Verification used disposable databases and test keys, not `data/campusfind.db`. No cloud resources, real mail, production secrets or live deployment were used.

## Release checks

| Check | Observed result |
| --- | --- |
| `npm test` | 195 passed, 0 failed, 0 skipped. Includes bundled fixture photos, guest gates, partial and stale edits, failed image retirement, displayed-only inbox reads, pickup, scoring provenance, unknown metadata, conservative alerts, minimal email delivery and decision evaluation. Deliberately failed writes emit sanitized constraint errors during rollback tests. |
| `npm run test:local` | 30 passed, 0 failed. Includes real local ONNX inference and sensitive-image processing in the same process. |
| `npm run typecheck` and `npm run build` | Passed. Build generated the stylesheet and `dist/server.js`. The CSS tool reported a nonfatal Browserslist data-age warning. |
| Clean installation | Repeated `npm ci --include=dev`, typecheck and build in an isolated source copy without `.env`, data, previous output, or shared `node_modules`. After `npm prune --omit=dev`, the production restart test still passed. The optional non-bundled GPU download was skipped. |
| `npm run test:production` | The built server started on loopback without an inherited `NODE_ENV` and had no demo mode. Two new accounts registered, published matching reports with a real masked photo, submitted proof and approved pickup. The server stopped and restarted on the same database and keys. Both sessions, fresh logins, the masked JPEG checksum, and the claimant's pickup survived. Completion marked both reports Returned and retired the code. |
| `npm run test:browser` and `npm run test:browser:local` | Both providers passed the final Firefox flows at 1440x900 and 390x844, including guest browsing and sign-in gates, guest claim continuation, required Found photos, report editing, public comparison, keyboard focus, private pickup and Bangla digits. Additional desktop checks cover an unconfirmed save, cancellation of pending detail reads, and inbox batches. ONNX stored vectors: 19/19 after desktop, 27/27 after mobile, finite, nonzero and 384-dimensional. |
| Showcase | `npm run demo -- --prepare-only` created 3 users, 13 reports, 5 pairs, 3 claims and 6 notifications in a fresh database. A separate API rehearsal on a fresh showcase ran the guide's two 90/100 wallet suggestions through approval and pickup: the chosen pair became Returned and the distractor stayed Open. |
| Matching | Four offline runs cover the frozen and separately authored challenge corpora, full reports and fresh title-only drafts, distinct from estimated alerts. [Counts, limitations, hashes and reproduction commands](showcase.md#what-we-measured). |
| Dependency audit | The November 26 `npm audit` and `npm audit --omit=dev` reported 0 known vulnerabilities for the locked tree. No package-lock change or new advisory query in the showcase update. This is a historical check, not a security certification. |

Desktop and mobile screenshots were inspected. Portable public-only captures are in the [showcase guide](showcase.md); claimant views and active codes must not be published. Each browser runner shuts down its listener and deletes its database fixture.

## Production configuration

| Setting | Requirement |
| --- | --- |
| `APP_URL` | The canonical public HTTPS origin, e.g. `https://lost-found.example.edu`, without a path. Use TLS termination at the host or a trusted reverse proxy. |
| `JWT_SECRET`, `HANDOVER_KEY` | Generate two independent random 32-byte values, encode each as 64 hex characters, and provision them in the host secret store. All replicas must use the same pair. Keep recovery copies separately from database backups. |
| `DATABASE_URL` | On Render/Vercel, use managed TLS libSQL. On a self-hosted Node server, an absolute `file:///...` URL outside `public/` is also allowed. Place it on a mounted persistent volume. An absolute path alone does not make a volume durable. |
| `DATABASE_AUTH_TOKEN` | Required for remote libSQL. Supply it separately, not in the database URL. |
| `STORAGE_MODE` | `db` in production (`auto` resolves to `db`). Reports, normalized private images, and their public derivatives persist together. The feed returns versioned thumbnail URLs, not embedded photos. Thumbnail responses use `private, no-store`. Sensitive edits regenerate from the private original or hide the public image. Local disk serving also requires a current report reference. Already downloaded or historically cached copies cannot be revoked. |
| `REPORT_EDIT_WINDOW_HOURS` | Non-negative integer, default `3`; `0` disables post publishing edits. The window is fixed from `createdAt` and cannot be extended by editing. |
| `AI_PROVIDER` | `lexical` is the predictable, no-download hosted starting point. `local` needs the optional runtime and cached model/resources. Cloud providers require explicit credentials and their own staging checks. Photos and private proof are not matching inputs. |
| `HOST`, `PORT` | Defaults: production listens on `0.0.0.0:3000`; the local development server and showcase default to loopback. Use the platform-assigned port when provided. |
| `ALLOWED_EMAIL_DOMAIN`, `SMTP_*` | Optional. Domain filtering is not mailbox verification or institutional SSO. Email requires `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS`; without them, in-app notifications work and email contents are not logged. Delivery is attempted inline and failures fall back to in-app only. |

The built entrypoint always selects production. A managed host or a remote database also enables production checks. Production refuses known seeded demo databases; development refuses a database already marked for production. There is no `/tmp` database fallback, privileged demo password, automatic staff enrollment, or production showcase seeding.

## Operating behavior

- Sessions carry a signed user ID, not profile details or a cached role. The server verifies HS256, issuer, audience and expiry, then looks up the current user. Deleted users cannot reuse a session. Cookies are HttpOnly, Secure in production, SameSite=Lax, and valid for seven days. Users with pre-release session tokens must sign in again.
- New passwords require at least 12 characters and at most 72 UTF-8 bytes. Login/registration use atomic database counters before password work. Each 15-minute fixed window allows 10 login or 5 registration attempts per normalized address; the coarser transport-peer ceilings are 600 and 120 respectively. A full budget returns `429` with `Retry-After`. Counters use keyed identifiers, expire, and are shared by replicas. Behind a proxy the peer budget can be shared; apply any finer client limits at trusted ingress rather than trusting caller-supplied forwarding headers.
- Credentialed cross-origin browser writes are rejected. API responses, including thumbnails, use `no-store`. Text requests are bounded at 32 KiB. Multipart report uploads allow a 5 MiB photo on Node/Render or 4 MiB on Vercel, plus limited form overhead; the same photo budget applies to multipart edits at `PATCH /api/items/:id`. Page scripts are same-origin; Tailwind utilities are compiled locally. Google Fonts styles/fonts are optional visual resources; the existing UI still uses inline event handlers.
- `PATCH /api/items/:id` is owner-only and requires `status = OPEN`, no claim referencing either side of the report, and an unexpired edit window. `type`, `status`, and `userId` are ignored from the payload. Saving re-embeds the report, updates `updatedAt`, replaces an uploaded photo, reprocesses the private original when the sensitive flag changes, and reconciles all matches involving that report in one transaction. Matching IDs and dismissals survive for pairs that remain at or above the publish threshold; stale pairs are removed; new qualifying pairs are created without sending alerts.
- The edit form submits `expectedUpdatedAt` (`editedAt` or `0` on an unedited report). Stale revisions return `409`. Omitted fields are preserved; explicitly clearing the zone, category or time means unknown. Historical rows keep their values: the old defaults cannot safely be distinguished from real user entries.
- Publication keeps all suggestions at 55 or above. At most one match alert is eligible: the leader must have corroborating public text, a 10-point lead, an open counterpart, and different owners. Silent suggestions are still available in Matches. Only displayed inbox IDs are acknowledged, and historical message bodies are not forwarded to the browser.
- Each pickup is stored as a versioned AES-256-GCM envelope with a fresh nonce and the claim ID as authenticated data. Only the active claimant sees the six digits. Approval notices direct the claimant to My Activity; neither email nor the mail fallback logs carry the code. The 24-hour expiry, five-attempt lock, explicit renewal and single-use handover remain in place.
- Startup pins a key fingerprint transactionally, including on an empty production database. It protects legacy approved plaintext codes, clears obsolete terminal codes, and verifies existing encrypted approvals before declaring the database ready. A mismatched key or unreadable approval refuses startup instead of making a live pickup silently unusable.
- `/api/health` performs a database read, including after initialization. Production readiness returns `503` on failure or after a three-second wait; concurrent probes share the in-flight check. A provider name in health is not proof that neural inference succeeded.

## Cutover and recovery

1. Take a consistent database backup or provider snapshot. For SQLite, use an SQLite-aware backup or stop writers and account for WAL state; do not copy a live `.db` alone. Protect separate backups of the keys and any existing disk photos. Practice the restore on a disposable copy first.
2. Do not promote the seeded development or showcase database. For an existing legitimate installation with disk-backed image URLs, migrate and verify **both** the private original and its masked public derivative before cutover. Startup refuses outstanding disk references. Never substitute the original for a missing public mask.
3. Install from the lockfile and run `npm run build`. Deliver `dist/`, `public/`, and locked runtime dependencies. Configure the secret store, durable database and HTTPS origin before starting. For Docker, mount a named volume at `/app/data` if using a file database; do not rely on the container writable layer. For Render use the supplied Blueprint with the required secret settings; for Vercel use the API entrypoint and `public` output directory.
4. On the intended staging host, check readiness, secure cookie delivery over HTTPS, two separate user sessions, a masked upload, and a handover across a real redeploy. Verify backup/restore and provider quotas. Test SMTP/cloud inference separately if enabling them. Only then promote using the host's normal release process.
5. Rotate `JWT_SECRET` separately (sessions are invalidated). Do not simply replace `HANDOVER_KEY`: retain it with its matching database. Changing it requires a tested offline rekey procedure for the pinned fingerprint and any outstanding approvals, with writers stopped. Roll back the artifact, database snapshot and matching key together if necessary. A migration does not retroactively encrypt old backups, logs or filesystem remnants; use protected storage and retention policies.

## Dependency record

| Originally flagged package | Release action |
| --- | --- |
| `@hono/node-server` 1.19.19 (moderate) | Updated to 2.1.11; verified serving HTML, CSS and public thumbnails from the built server. |
| `nodemailer` 6.10.1 (high) | Updated to 10.6.1 and its bundled types. Offline delivery/error tests passed; no real SMTP was used. |
| `zod` 3.25.76 (high) | Updated to 4.6.7. Valid minute-only campus times and compact explicit offsets are normalized before strict calendar validation. |
| `esbuild` 0.27.7 (low, build-time) | Removed the build wrapper requiring the affected range; the single server entry builds directly with 0.28.2. Tailwind 3.4.19 is a build-only replacement for the external browser script. |

Showcase release SHA256 (same local build): `package-lock.json` `714e527c4317e387ce378f23e466302769b38101fffb702045f488a8ce585fd5`; `dist/server.js` `299ae7cdba060e99a10dd9fcbc3959deabb1ad047954ccf9f2e610b09af8d94f`; `public/utilities.css` `96ff54a1a6ae5f35b534a2e29e4fa4c892736a1c663d973b4ef58301ab28f475`; `public/app.js` `4ea4abb7561dfdcdc34a4a3ea95eb224e61f3a0eab3e3a316764e02f7eea78e9`; `public/index.html` `39165cbd44b9a35fec0824727627be80dd179352ad4a58177837e23743fd692f`.

**Not verified here:** Docker was not installed, so the image was not built or run. Render, Vercel, hosted libSQL, public HTTPS, live SMTP, third-party model APIs and hosted CI were not exercised. Host templates are preparation, not evidence of a deployment. Database encryption for other private application fields and full-disk/backup encryption are separate from pickup-code encryption.
