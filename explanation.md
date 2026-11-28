# CampusFind — Team Explanation and Demo Script

This document has two jobs:

1. Give you words you can read or paraphrase while showing CampusFind to teammates.
2. Explain the technology and mechanisms underneath in plain language.

No secret values, private proof, active pickup codes, or student data appear here.

---

## 1. One-line purpose

CampusFind helps students find lost items across English, বাংলা, and Banglish reports. It suggests possible leads from **public details only**, then lets a finder or campus desk review private proof before a human confirms the return.

---

## 2. Ready-to-say 60-second pitch

> CampusFind is a university Lost & Found tool built around one careful idea: the matching engine can surface a possible lead, but it never decides who owns an item. A student writes what they lost in English, বাংলা, or Banglish. A finder writes what they found. The system compares public details like the title, description, category, campus zone, and time. If two reports look related, the student sees a side-by-side comparison, not a verdict. The score is only a ranking; it is not proof of ownership and it is not a probability. When the student believes a report is theirs, they submit a private identifying detail. The finder or desk reviews that proof and, if satisfied, issues a six-digit pickup code. The code expires after 24 hours, locks after five wrong tries, and only the active claimant ever sees it. At handover, the finder enters the code, and both reports become Returned.

If someone asks why the app does not return items automatically:

> Because a similar description is not ownership. Two people can describe the same black wallet. Photos and private proof are deliberately kept out of the score. A person still makes the final decision.

---

## 3. Ready-to-say 4-minute demo script

### Setup before starting

- Use `npm run demo` from `E:\campusfind` and open `http://localhost:3001`.
- Use **two separate browser profiles**: Finder in one, Student in another. Ordinary tabs share the same login cookie.
- Each demo launch creates a fresh disposable database. It does not reuse or reset anyone's real data.
- The default demo provider is `lexical`, so no model download, API key, or mail service is needed.
- Demo accounts use password `demo1234`:
  - Student: `student@diu.edu.bd`
  - Finder: `finder@diu.edu.bd`
  - Desk: `desk@diu.edu.bd`
- For the quick showcase, use the one-click demo shortcuts in the sign-in dialog.

Before the timer, in the Finder profile, publish two Found reports:

| Found title | Public description |
| --- | --- |
| Black wallet with a red zipper | Black fabric body; bright red zipper. |
| Red wallet with a black zipper | Red fabric body; black zipper. |

Choose **Wallet**, zone **AB4**, and leave occurrence time blank. Put one harmless identifying detail in the **private** field of the first wallet only, and tell the person playing Student off-screen. Do not record it on screen.

### 0:00 — Report

Say:

> I lost a wallet. I am going to describe it in Banglish, because that is how many students actually type: “Kalo wallet, lal zipper.” I will leave the time blank because I do not know exactly when it happened.

As Student:

- Choose **Report lost item**.
- Title: `Kalo wallet, lal zipper`
- Description: `Black wallet with a red zipper. Class sheshe hariyechi.`
- Category: Wallet
- Zone: AB4
- Occurrence time: leave blank
- Publish

On a phone, use **Jump to match preview** to reach the live preview quickly.

### 1:00 — Compare

Say:

> The app found two wallets that both mention black, red, and a zipper. That is exactly why we do not call this a match. The colors belong to different parts of the object.

As Student:

- Open **Matches → My reports**.
- Expand **Compare public details**.
- Point to the comparison table: shared, different, and missing fields.
- Say that in this lexical demo both wallets score **90/100**.

Say:

> A tie is a reason to read, not a reason to send an alert. The header tells you which engine is configured; the pair itself tells you which scoring method actually produced this result.

### 2:00 — Verify

Say:

> Now the human step. I choose the wallet I believe is mine, and I submit a private detail that is not shown in the public comparison.

As Student:

- Open the black-bodied Found wallet.
- Confirm the freshly created Lost report is selected.
- Submit the agreed private detail.

In the Finder profile:

- Open **My Activity**.
- Review the proof before approving.

Say:

> The finder sees the proof, not a score-driven automatic decision. Approval creates a pickup code, but the finder does not see the digits.

### 3:00 — Return

As Student:

- Open the inbox pickup notice.
- Go to **My Activity** to see the code when approved.

At handover, the finder enters the claimant's code. English or Bangla digits both work. Both reports become **Returned**.

Say:

> The code is single-use, expires after 24 hours, locks after five wrong attempts, and is stored encrypted. The notice points you to My Activity; it never sends the digits in the message or email.

If projecting or recording, show the final Returned state, not the private proof or active code screens.

### Short alternate demo

Use the prepared expired ID pickup to show renewal. Explain that a desk drop-off label means **reporter-reported**, not verified staff receipt.

---

## 4. Plain-language end-to-end flow

1. **Student or finder signs in.** A signed session cookie identifies the user.
2. **They write a report.** Found reports require a real photo; Lost reports may omit one.
3. **The server validates and cleans the text.** Campus time without a zone is treated as Asia/Dhaka. Empty category, zone, or time stays unknown.
4. **The photo is processed.** It is normalized to a 4:3 JPEG. Sensitive items get a server-side blur mask for the public version.
5. **The matching engine compares public text only.** It looks at description, title, category, zone, and time. Photos and private proof are never inputs.
6. **Suggestions are saved.** Every qualifying pair at score 55 or above is stored, but at most one notification alert is sent.
7. **The student compares.** The UI shows shared, different, and missing public details.
8. **The student claims privately.** They submit a private ownership detail linked to their own Lost report.
9. **The finder or desk reviews.** They approve or reject the claim. Approval issues a pickup code.
10. **Handover completes.** The finder enters the code. Both reports become Returned.

Guests can browse public reports and photos. Matches, draft previews, posting, hiding suggestions, claiming, and activity require sign-in.

---

## 5. Tech stack cheat sheet

| Area | Technology | What it does here |
| --- | --- | --- |
| Runtime | Node.js `>=20.9.0` (verified on 24.16.0) | Runs the server and build tools. |
| Language | TypeScript `^5.7.3`, ESM | Typed application code; compiled/bundled for production. |
| HTTP framework | Hono `^4.7.4` | Routing, middleware, validation integration, error mapping. |
| Node server | `@hono/node-server` `^2.1.11` | Runs the Hono app over Node and serves static files. |
| Validation | Zod `^4.6.7` | Checks report, auth, claim, and time inputs. |
| Database ORM | Drizzle ORM `^0.45.4` | Typed queries and schema definitions. |
| Database client | `@libsql/client` `^0.18.0` | Local SQLite-style file DB or remote libSQL. |
| Auth token | `jose` `^5.9.6` | HS256 signed session JWT. |
| Password hashing | `bcryptjs` `^2.4.3` | Password verification and demo account hashes. |
| Matching | Custom hybrid scorer + pluggable embeddings | Lexical cross-lingual matching, optional neural embeddings. |
| Neural backends | Gemini `text-embedding-004`, OpenAI `text-embedding-3-small`, local ONNX via `@huggingface/transformers` `^4.3.2` | Turn text into vectors when configured and available. |
| Image processing | `sharp` `^0.35.4` | Normalize photos and produce blurred public masks. |
| Email | `nodemailer` `^10.6.1` | Optional SMTP delivery; in-app notifications always work. |
| Frontend | Vanilla JavaScript in `public/app.js` | Single-page UI, forms, modal dialogs, feed, matches, activity. |
| Styling | Tailwind CSS `3.4.19` + custom CSS tokens | Compiled utility classes and the visual system. |
| Fonts | Inter and Hind Siliguri, with Nirmala UI fallback | English and Bengali typography. |
| Build | esbuild `~0.28.2`, `tsx` `^4.19.3` | Bundle production server; run TypeScript directly in dev/tests. |
| Tests | Node built-in test runner, Playwright `1.65.1` in CI | Unit, workflow, production, and Firefox browser tests. |
| Deployment targets | Render Blueprint, Vercel function, Docker image | Host templates for three ways to run the app. |
| CI | GitHub Actions | Audit, typecheck, tests, build, production test, evaluations, browser tests. |

Playwright is a test-only tool installed externally or by CI; it is not a runtime dependency of the app.

---

## 6. Architecture in plain language

### Entry points

- `src/server.ts` — local dev and Node/Render server. It registers static serving from `public/`, waits for the database, then starts HTTP.
- `src/start.ts` — production bundle entrypoint. It forces production mode before importing the server and is bundled into `dist/server.js`.
- `api/index.ts` — Vercel serverless entrypoint. It exports the Hono app; Vercel serves `public/` separately.
- `src/demo.ts` — isolated showcase server on port `3001` with a fresh disposable database.

### Request lifecycle

Every API request goes through the same basic chain:

1. Security headers are added.
2. API responses are marked `private, no-store`.
3. In production, unsafe cross-origin writes are rejected.
4. Body size is limited: 32 KiB for text, about 5 MiB for photo uploads on Node/Render, 4 MiB on Vercel.
5. Database readiness is checked.
6. The route handles the request.
7. Errors are mapped to safe responses. Database conflicts become HTTP 409; unexpected errors become a generic 500.

### Database

Tables live in `src/db/schema.ts`:

- `users` — accounts and roles.
- `items` — Lost and Found reports, public and private image references, embeddings, status, and step.
- `matches` — saved suggestions between a Lost and a Found report.
- `match_dismissals` — per-user hidden suggestions.
- `claims` — ownership claims, review state, and sealed pickup codes.
- `notifications` — in-app inbox messages.
- Migration tables such as `deployment_keys` and `auth_limits` support key pinning and rate limits.

`ensureDbReady()` in `src/db/init.ts` creates tables, migrates older databases, and seeds demo data in development. Production refuses seeded demo databases and refuses to start with an invalid pickup key fingerprint.

### Frontend

`public/index.html` has four views:

- Feed
- Matches
- Report
- My Activity

`public/app.js` handles state, API calls, dialogs, hash navigation, live preview, uploads, claims, review, and handover. It uses generation counters so a slow old response cannot overwrite a newer screen.

### Dev, production, and hosted modes

- **Dev:** `npm run dev`, currently configured in `.env` for `http://localhost:3210` with a photo-seeded local database.
- **Demo:** `npm run demo`, isolated fresh database on `http://localhost:3001`.
- **Production Node/Render:** `npm start` runs `dist/server.js`; production requires HTTPS origin, durable database, independent random keys, and `STORAGE_MODE=db`.
- **Vercel:** static files come from `public/`; `/api/*` rewrites to `api/index.ts`; photo budget is smaller.
- **Docker:** multi-stage build, non-root user, persistent volume, and production defaults.

---

## 7. Underlying mechanisms

### Matching score

The score is a ranking built from four signals:

```text
58% text similarity
18% same or nearby campus zone
14% same category
10% time proximity
```

Important rules:

- If there is a strong contradiction — different item kind, different model, negation, or clearly different color — the score is zero.
- Metadata alone cannot create a suggestion. Text must contribute.
- If both embeddings are valid, text similarity is `72% neural + 28% lexical`. If embeddings are missing or invalid, lexical matching works alone.
- If text overlap is almost zero and both categories are known but different, the score is strongly reduced.
- The final score is capped at 98. It is never an ownership probability.

### Preview, publish, and alerts

| Stage | Threshold | Behavior |
| --- | ---: | --- |
| Live draft preview | 42 | Shows up to three leads while typing. No database write, no alert. |
| Saved match / Matches view | 55 | Stored and visible to signed-in users. |
| Notification alert | 55 and more | At most one candidate, only with corroborating public text and a 10-point lead. |

A below-threshold runner-up cannot be promoted just because the leader lacks evidence. Silent suggestions remain available in Matches. The UI refresh path recomputes scores in place; it does not replay alerts.

### Evidence comparison

`describeMatch()` compares exactly six public fields:

- Title
- Description
- Category
- Campus zone
- Specific location
- Occurrence time

Each field is marked **shared**, **different**, or **missing**. Private verification answers, private photos, public image URLs, and embeddings are not part of the evidence table.

Unknown means unknown:

- Empty category and zone stay empty.
- Missing occurrence time is stored as `0`.
- The UI says “not specified” or “Not provided”; it does not invent a date or place.

### Bangla and Banglish handling

`src/ai/banglish.ts` normalizes English, Bengali, and romanized words into shared concept tags. For example, `kalo`, `কালো`, and `black` can line up. It also watches for negation and contradictions, so “black wallet” and “wallet not black” do not become a match.

### Photos and privacy

Every uploaded photo becomes:

- A private, normalized 800×600 4:3 JPEG.
- A public copy. If the report is sensitive, the public copy is blurred server-side and slightly darkened.

Sensitive categories such as ID card, NID, and bank card are forced to sensitive mode. A failed image transform is rejected rather than falling back to the original bytes.

Storage modes:

- `db` — JPEGs are stored as data URIs in the database; required in production.
- `disk` — local files under `uploads/public` and `uploads/private`.

There is no public route for private images. Public disk thumbnails are served only if a committed database row references them.

### Claims and pickup codes

Report steps:

1. Reported
2. Match found
3. Verification pending
4. Returned

A claim links one claimant-owned Lost report to one Found report. The claimant submits private proof. The finder or desk approves or rejects it.

On approval, the server creates a six-digit code:

- Stored as an AES-256-GCM encrypted envelope.
- Nonce is fresh each time.
- Claim ID is authenticated data.
- Valid for 24 hours.
- Locks after five wrong attempts.
- Renewal is explicit and never repeats the old digits.
- Bengali digits are accepted and normalized.
- Codes are shown only to the active claimant in My Activity after approval.

On successful handover, the claim becomes Completed, both reports become Returned, competing pending claims are rejected, and both parties are notified.

### Notifications and email

Notifications are database rows. Message text is rebuilt from public facts when displayed, so old messages cannot leak private proof or pickup codes.

Email is optional. It needs `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS`. Without them, in-app notifications still work. Delivery is attempted after the database commit; failure does not roll back the action and does not log private content.

### Auth and security controls

- Passwords: at least 12 characters, at most 72 UTF-8 bytes, bcrypt cost 10.
- Session: HS256 JWT with issuer, audience, expiry, and a re-read of the current user row.
- Cookie: `campusfind_session`, HttpOnly, SameSite=Lax, Secure in production, 7 days.
- Rate limits: 10 login attempts and 5 registrations per address per 15-minute window, plus coarser peer limits.
- Headers: `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, HSTS in production.
- Production writes require a matching Origin and non-cross-site fetch.
- Error responses hide SQL details.

---

## 8. Numbers and honesty notes

Always say this first:

> These counts are offline synthetic retrieval decisions — not people helped, not notifications actually delivered, and not ownership probabilities.

| Dataset and provider | Correct first | Correct in saved top 5 | Correct in title-only preview top 3 | Absent item still suggested | Correct alerts on positives | Wrong alerts on positives / absent |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen · lexical | 18/30 | 30/30 | 28/30 | 6/10 | 3/30 | 0/30 · 0/10 |
| Frozen · local ONNX | 22/30 | 30/30 | 16/30 | 5/10 | 3/30 | 0/30 · 0/10 |
| Challenge · lexical | 3/4 | 3/4 | 2/4 | 3/4 | 0/4 | 0/4 · 0/4 |
| Challenge · local ONNX | 1/4 | 3/4 | 0/4 | 3/4 | 0/4 | 0/4 · 0/4 |

Interpretation to say out loud:

- The stricter alert rule was quiet on absent items, but it also missed many positive queries.
- Students should browse Matches, not wait for a notification.
- Saved lists still contain wrong candidates.
- The title-only preview is not the full-report shortlist.
- The holdout has only five absent items, so the rates are not campus-wide accuracy.

Additional honesty notes:

- The proposed five-participant student usability study has **not** been run.
- Docker, hosted deployment, live SMTP, public HTTPS, and cloud model APIs were **not** exercised in local verification.
- `npm audit` reported 0 known vulnerabilities in a historical check; that is not a security certification.
- Pickup-code encryption is separate from general database, disk, and backup encryption.
- The 13 showcase reports and five pairs are curated checkpoints, not live discoveries.

---

## 9. Current verification snapshot

As recorded in `docs/phase5-readiness.md` after the November 28 showcase merge:

| Check | Result |
| --- | --- |
| `npm test` | 195 passed, 0 failed, 0 skipped |
| `npm run test:local` | 30 passed, 0 failed; real local ONNX inference included |
| `npm run typecheck` and `npm run build` | Passed; `dist/server.js` and compiled Tailwind CSS produced |
| `npm run test:production` | Passed; restart and two-user handover survived on the same database and keys |
| `npm run test:browser` | Passed at 1440×900 and 390×844 with the lexical provider |
| `npm run test:browser:local` | Passed at both sizes; ONNX vectors 19/19 desktop and 27/27 mobile, finite, nonzero, 384-dimensional |
| Showcase seed | 3 users, 13 reports, 5 pairs, 3 claims, 6 notifications |

The browser suite covers guest browsing and gates, required Found photos, report editing, public comparison, keyboard focus, private pickup, Bangla digits, cancellation, and inbox batches.

---

## 10. Local run notes

- `npm run dev` from `E:\campusfind` currently opens `http://localhost:3210/`.
- `npm run demo` opens an isolated showcase at `http://localhost:3001/`.
- `npm run build` creates `dist/server.js`; `npm start` runs the production artifact.
- Do not put real private proof, active pickup codes, or student data in screenshots or public docs.
- `.env` contains local secrets; never paste it into a document or chat.
- The demo clears cloud keys and SMTP in-process, so the local `.env` does not affect the showcase.

---

## 11. Quick glossary

| Term | Plain meaning |
| --- | --- |
| API | The structured way the browser talks to the server. |
| Hono | The small web framework that defines the API routes. |
| Drizzle | The typed layer that writes and reads database rows. |
| libSQL / SQLite | The database engine used locally and by the managed remote option. |
| Zod | A checker that rejects badly shaped requests. |
| JWT | A signed token saying who is logged in. |
| bcrypt | A password hashing method that makes stored passwords hard to reverse. |
| Embedding | A numeric representation of text meaning, used only when available. |
| Lexical matching | Matching words and concepts without a neural model. |
| Hybrid scoring | Combining word-level and meaning-vector signals. |
| Sharp | The image library that resizes and blurs photos. |
| Masked photo | A blurred public copy of a sensitive image. |
| Claim | A private request to be matched with a Found report. |
| Pickup code | A short-lived single-use code that completes a return. |
| AES-256-GCM | Encryption that also detects tampering. |
| In-app notification | A message stored in CampusFind's own inbox. |

---

## 12. Where things live

| File or folder | Role |
| --- | --- |
| `src/app.ts` | Middleware, health check, error handling, route mounting. |
| `src/server.ts` | Starts the Node server and serves static files. |
| `src/config.ts` | Reads environment and enforces production settings. |
| `src/routes/auth.ts` | Login, registration, logout, notifications. |
| `src/routes/items.ts` | Reports, feed, preview, matches, editing. |
| `src/routes/claims.ts` | Claims, review, renewal, handover. |
| `src/ai/matcher.ts` | Scoring, thresholds, evidence, alert selection. |
| `src/ai/banglish.ts` | Cross-lingual normalization and contradiction checks. |
| `src/ai/provider.ts` | Chooses Gemini, OpenAI, local ONNX, or lexical fallback. |
| `src/services/media.ts` | Photo processing and storage helpers. |
| `src/services/auth.ts` | Session tokens and cookies. |
| `src/services/auth-limit.ts` | Rate limit counters. |
| `src/services/pickup-code.ts` | Pickup code encryption and verification. |
| `src/services/email.ts` | Optional SMTP delivery. |
| `src/db/schema.ts` | Database tables. |
| `src/db/init.ts` | Migrations, readiness, development seeding. |
| `src/db/showcase.ts` | Curated 13-report showcase seed. |
| `public/index.html` | Single-page UI markup. |
| `public/app.js` | Frontend behavior and API calls. |
| `docs/showcase.md` | Four-minute walkthrough and evaluation numbers. |
| `docs/phase5-readiness.md` | Release and verification record. |
