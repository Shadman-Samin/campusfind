# CampusFind — Final UI Redesign & Unification
### Execution brief for the project agent

---

## 0. How to execute this brief

- You are the project agent. **Execute everything end to end, autonomously.** Do not ask questions unless you are truly blocked (cannot run the app, missing tool). For any ambiguity: pick the option that best satisfies sections 2–5, write it in the **decision log** (section 11), and continue.
- **MUST / MUST NOT are binding.** Every requirement has an ID (`R1`, `R2`, …). Your final report must give a pass/fail with evidence for every ID.
- Verify by **running the app and looking at real screenshots**, never by assumption. If you did not see it work, it is not done.
- Work on a new git branch `ui-redesign`. Commit at the end of each phase. Do not push. Do not merge.
- Read first: `AGENTS.md`, `UI_3D_SPEC.md`, `docs/IMPLEMENTED_VS_SIMULATED.md`, `docs/MATCHING.md`, `public/tokens.css`, `public/network.css`, `public/index.html`, `public/app.js`, `public/network.html`, `public/network.js`, `public/explorer.js`, and your own `audit_screenshots/`. Where `AGENTS.md` conflicts with this brief, this brief wins; log the conflict.

---

## 1. Mission

CampusFind today is **two prototypes** (the legacy campus app at `/`, and "Beacon" at `/network.html`) with different looks, navigation, fonts, data, and quality. Turn it into **one finished, presentation-ready product**.

The result must be:
1. **Usable** — a student can report, find, claim and recover an item without instructions.
2. **Functional** — every visible control works; no dead buttons, no fake data, no dev language.
3. **Visually stunning** — memorable, cohesive, crafted. Not a template.
4. **On-personality** — it feels like a lost-and-found for a Dhaka university campus (section 2).

Context: AI-Based Lost and Found Matching System, Daffodil International University, Dhaka. Users: students (main), finders, staff desk. Language: English and Bangla (বাংলা). This is a capstone's **final version**; the owner will present directly from it, so it must be flawless on desktop and phone.

**Scope:** UI/UX redesign + unification, plus only the small backend changes in section 6. Everything else is out of scope (section 7).

---

## 2. Personality and design direction (binding)

**Personality words:** warm · hopeful · trustworthy · local · calm · human.
**Not:** corporate, cold "security tool", playful-childish, alarmist, generic SaaS.

**Core idea:** *a signal that guides a lost thing back home* — the campus noticeboard (paper, pins, tags) built with modern craft. Brand line to keep and use: **"Public details. Private proof. Human decisions."**

| Area | Requirement |
|---|---|
| Palette | Start from `public/tokens.css` (Claim Check background, deep green primary). Refine, do not reinvent. One signature accent used sparingly for "signal / match" moments (a daffodil-yellow nod to the university is welcome). Distinct, colour-blind-safe status colours for Lost, Found, Possible match, Returned, Problem. All text AA contrast in **both** themes. Dark theme is designed on its own, not an inversion. |
| Type | One expressive heading face + one highly readable text face + a **proper Bangla face** (e.g. Hind Siliguri / Noto Sans Bengali / Anek Bangla) that pairs visually with the Latin faces. Mono only for codes. All fonts self-hosted, OFL-licensed, subset woff2. **Banned:** system-default look, Arial Black–style heavy headings, negative letter-spacing on Bangla. Bangla needs generous line-height (~1.6+). Wrap Bangla spans with `lang="bn"`. |
| Signature motifs | (a) Report cards read as **tags** (notch / string-hole detail, restrained, consistent). (b) A **beacon pulse** around the pin on the hero (slow, subtle, off under reduced-motion). (c) A **match reveal** moment: lost and found cards slide together, a connecting line draws once. (d) A calm **"Returned" celebration** state at handover (restrained, not confetti). |
| Imagery | An **original, consistent SVG illustration set** for items without photos: bag, wallet, phone, earbuds, keys, watch, ID/card, bottle, umbrella, laptop/charger, book/notebook, glasses, other. Theme-aware. **No grey or brown placeholder rectangles anywhere.** |
| Icons | One inline SVG sprite (open licence such as Lucide/ISC with licence noted in `public/CREDITS.md`, or hand-drawn). **No emoji, no icon fonts, no CDN.** |
| Layout | 4/8 px spacing scale, radius scale (8/12/20), max 3 elevation levels, container ~1200 px, breakpoints 360 / 768 / 1024 / 1280. Equal-height card grids with a fixed image ratio. |
| Motion | Purposeful, 120–300 ms, one easing curve family. Skeleton loaders. Everything respects `prefers-reduced-motion`. |
| Voice | Short, kind, plain words. Sentence case. No jargon. Errors say what happened and what to do next. Proper English or proper Bangla only — **never Banglish in UI text** (Banglish stays supported as *search input* only). |

**Banned look:** purple/blue gradient heroes, glassmorphism everywhere, neon, stock-photo hero, emoji icons, lorem ipsum, centered-everything template layouts, decorative clutter.

**Plain-language mapping (use these, not dev terms):**
candidate → *possible match* · custody → *held by finder / held at the desk* · dispute → *report a problem* · persisted events → *activity* · `verification_passed` → *ownership check passed* · "step 2/4 (OPEN)" → a visual timeline · "Stored Candidate" / "unplaced placement" → remove or humanise.

---

## 3. Defects to eliminate (found in audit + screenshot review)

Each must be demonstrably gone in the final screenshots.

| ID | Defect |
|---|---|
| D1 | **Two products**: different header, nav, fonts, colours, data; "Campus app ↗" link between them; brand mixed ("BEACON / DHAKA" tag). |
| D2 | Showcase/simulation block ("Recovery, live", "Persisted events") and a "DEMO DATA" banner render at the bottom of **every** Beacon page; "Live simulation" and "Under the hood" tabs shown to everyone. |
| D3 | **Test data in the UI**: "Browser 1440 1796193496217 black wallet", "Rejected 1440 …", "Inbox FOUND item", "Inbox LOST item", "Location not specified" junk. |
| D4 | **Raw internal strings**: `demo-hero:reports:1`, `#CF-d7764da7-41d9-…`, "event 1", `verification_passed`, "lost / open", "Item owner · owner", "candidate → suggested", "persisted". |
| D5 | Solid **brown block** for missing photo; empty **blue-grey blocks** in claim review cards (My Activity). |
| D6 | Scores shown as authority: "100/100", "98/100", toast "Match score: 98/100". (Generic items can score 98.) |
| D7 | Inconsistent dates: `mm/dd/yyyy` inputs, `29/11/2026`, `29 Nov, 12:00`, `2 Dec 2026, 10:37`, "Posted 2h ago". |
| D8 | Mobile top tabs overflow and cut off mid-label; numbered `01–08` desktop nav feels like a dev console. |
| D9 | Typography: very heavy generic headings in legacy; Bangla in fallback font; mono labels everywhere in Beacon. |
| D10 | Two different report-form patterns; native "Browse… No file selected" input; plain checkbox for sensitive info. |
| D11 | Mobile modals clip text and collide with toasts. |
| D12 | Match screen shows developer language: "Raw / normalized", "Weight / contribution", "Deterministic lexical fallback", "Semantic image model unavailable". |
| D13 | 3D explorer: overlapping labels, tiny canvas on mobile, 8 filter controls before the map. |
| D14 | Every place says "0 lost · 0 found · 0 sightings"; map and list duplicate each other without hierarchy. |
| D15 | Inbox items have no content ("• match … Open this update for current details"). |
| D16 | Match badge counts inconsistent (3/4/7/9) because matches are global, not per user. |
| D17 | No profile/settings screen, no visible saved searches/watchlist, no staff desk entry — although APIs exist. |
| D18 | Bare empty states ("No custody or disputes."). |
| D19 | Inconsistent card heights, radii, shadows; two different dark-mode behaviours. |
| D20 | UI chrome is English only while the product claims Bangla support. |
| D21 | Legacy UI uses inline CSS, inline event handlers, generated Tailwind utilities and hardcoded values; CSP needs `unsafe-inline` for attributes. |
| D22 | Toasts/status copy leak dev language. |
| D23 | Compare table cramped on mobile. |
| D24 | Toast overlaps content/modals. |

**Keep (good ideas already present):** the footer line; compare-the-evidence concept with "Shared / Different / Wording differs" tags; 4-step report with live public-card preview; recovery timeline idea; handover code; protected messages; 2D/3D venue explorer; reduced-motion fallback; dark theme; tokens.

---

## 4. Product structure

### 4.1 Information architecture (refine only with a logged reason)

- **One brand:** CampusFind. One header, one nav, one footer, one design system. "Beacon" is retired from the UI (may stay as an internal module name).
- **Desktop primary nav (max 5):** Home · Reports · Places · Matches · My Recovery. Primary CTA button: **Report an item**.
- **Account menu:** Profile & settings · Saved searches · Notifications · Theme · Language (if built) · Sign out.
- **Mobile:** bottom tab bar — Home · Reports · **＋ Report** · Matches · Me. No horizontally scrolling tab strip.
- **Staff only:** *Desk* (wraps review queue, custody, disputes, handover).
- **Presenter mode (hidden by default):** see R11.
- Old URLs `/index.html` and `/network.html` MUST redirect to the new app (map old hashes where possible). Routing stays hash-based and framework-free.

### 4.2 Screens (all required)

| Screen | Must include |
|---|---|
| **Home** | Hero "Where did you lose something?" with place-first search, Report lost / Report found, live schematic map with beacon pulse, recent reports, "How a lead becomes a recovery" (4 steps), community activity. |
| **Reports (feed)** | Search (English / বাংলা / Banglish), Lost/Found/All, category, place, colour, date, sort; collapsible filters on mobile; tag-style cards; "show more" incremental rendering. |
| **Report detail** | Photo or illustration, public details, place/zone, timeline status, owner actions (edit within window, withdraw), visitor actions (start claim, add sighting). Opens as page or drawer — consistent everywhere. |
| **Report an item** | One 4-step wizard (What → Where & when → Photos → Private proof) with live public-card preview **and** live possible-match preview. Styled dropzone with preview/remove; camera capture on mobile; sensitive-info blur **defaults ON** for ID/card/wallet categories with a clear explanation; private-proof guidance with good/bad examples and 3–1000 counter; draft survives accidental refresh. |
| **Places / Place** | Places ranked by activity (hide zero-count clutter), schematic map as the hero with list beneath; place page with zones, reports at place, 2D/3D explorer. |
| **Explorer** | Label collision handling; **2D default on mobile and reduced-motion**; 3D lazy-loaded only when chosen; filters collapsed behind one control. |
| **Matches** | **Mine only.** Lead cards with qualitative band (R9), side-by-side compare, plain-language "why this lead", differences highlighted, actions: Start a claim / Not mine. Mobile compare is stacked, not a squeezed table. |
| **Claim flow** | Question → private answer → clear status → next step. Strong privacy copy. |
| **My Recovery** | Tabs Active · Claims · Returned. Per-case timeline (Reported → Possible match → Claimed & verified → Handed over; rejected/expired/disputed shown gracefully). Review panel shows claimant answer vs finder's verification detail side by side. Handover code shown large, copyable, with expiry countdown; finder enters the 6-digit code with a segmented input. Protected messages. Calm "Returned" state. |
| **Inbox** | Real sentences ("Possible match for your Light grey canvas backpack at Farmgate"), read/unread, deep links, preferences. |
| **Profile & settings** | Name (editable), email (read-only), notification preferences, theme, language, saved searches/watchlist list with remove, sign out. |
| **Desk (staff)** | Review queue, custody, disputes, handover — existing features, redesigned. |
| **How it works** | Plain explanation + architecture view for the presentation. |
| **Auth** | Designed sign-in / register: live password-requirement checklist (min 12 chars), allowed-domain hint if configured, human errors, return-to-where-you-were. |
| **System pages** | 404, offline/slow, error — all on-brand. |

### 4.3 Required states on every screen

loading (skeleton) · empty (illustration + next action) · error (human message + retry) · signed-out · 1 item · 50 items · very long title · Bangla text · no photo · slow network.

---

## 5. Hard requirements

### Unification & product
- **R1** One app, one shell, one design system. A user must never perceive two products. No visible references to the old split.
- **R2** A report created in the UI MUST appear consistently in feed, place, matches, My Recovery and inbox. If the two data paths (`/api/items…` and `/api/network/…`) cannot be presented that way, bridge them **additively only** (new nullable columns/tables or read adapters; never destructive). The campus flow (auth, reports, matching, claims, handover) is the system of record. Log the chosen mechanism and tradeoffs.
- **R3** No feature is removed. Every capability listed in the audit's feature matrix stays reachable (including place network, explorer, match evidence, custody, disputes, messages, inbox, watchlist/saved search).
- **R4** Every visible control works. No dead buttons, no placeholder links, no mock data outside demo mode.

### Visual system
- **R5** A single hand-written CSS design system: `tokens.css` (light + dark) → `base.css` → `components.css` → page files. **No inline `style=` attributes** (CSS custom properties via JS are fine), **no inline event handlers**, no generated Tailwind utilities in shipped UI; remove the Tailwind dependency if nothing else uses it.
- **R6** Component library (documented in `docs/DESIGN_SYSTEM.md`, rendered on an unlinked `public/styleguide.html` in both themes): Button (primary/secondary/ghost/danger, loading), IconButton, Input/Select/Textarea, Dropzone, Date-time field, Chip/Status tag, Report card (tag motif), Lead card, Timeline, Modal + Bottom sheet, Toast, Tabs, Skeleton, Empty state, Banner, Badge, Avatar.
- **R7** One date/time formatter, Asia/Dhaka, used everywhere (e.g. "Today, 10:37", "29 Nov 2026, 12:00"). Inputs use native pickers but show the formatted value back. Bangla numerals when language is Bangla (if R12 built).
- **R8** Both themes polished on every screen; theme toggle is an icon button with accessible state.

### Trust & content
- **R9** Never display a bare "score/100" as the headline. Show a **band**: *Strong lead* (only when the backend marks distinctive evidence) · *Possible match* · *Weak* (preview only), with a small meter. Numeric similarity lives in a "Details" disclosure labelled *a ranking signal, not proof of ownership*. Never render "100". Replace toast copy accordingly. Remove developer vocabulary (D12) from student-facing views; technical evidence may live behind a "How this was ranked" disclosure.
- **R10** **No raw IDs, enum values, test strings or placeholder text** reach the UI. Add an automated test that renders every screen and fails on: `Browser 1440`, `Inbox FOUND`, `Inbox LOST`, `demo-hero`, `lorem`, `TODO`, `undefined`, `null`, `NaN`, `[object`, `verification_passed`, and any `#CF-` id outside a "Details" disclosure.
- **R11** **Presenter mode**: hidden by default; enabled with `?present=1` or `Shift+P` (remembered in `sessionStorage`). It shows a **docked drawer** (scenario picker, persona, Back/Next/Replay/Reset, activity trace) — never inline at the bottom of pages. A small "Demo data" chip appears only on seeded items in demo mode, never a full-width banner. In non-demo/production mode, presenter features are absent.
- **R12** All UI strings live in one module (`public/js/strings.js`). **Stretch (all-or-nothing):** an English / বাংলা toggle covering *every* user-facing string. If you cannot cover everything, do not ship a half-translated toggle; keep the strings module and report it as next-round.
- **R13** Seeded demo data (`npm run demo`) is **curated and realistic**: ~12–16 reports on DIU campus (AB4/Knowledge Tower, library, cafeteria, gates) and Farmgate/Agargaon metro, mix of Lost/Found/Returned, with category illustrations or properly credited CC photos (credit line rendered under the image, not overlaid; list in `public/CREDITS.md`), one fully-prepared story for the presentation (see section 9, P5), and no test-run artifacts.

### Accessibility, performance, structure
- **R14** WCAG 2.2 AA: contrast, visible focus rings, full keyboard operation, 44 px touch targets, labelled form fields, `aria-live` for toasts, focus trap + restore in modals/sheets, `lang` attributes, `prefers-reduced-motion` and `prefers-color-scheme` honoured. Zero serious/critical axe violations on every screen in both themes, including the former legacy screens.
- **R15** Responsive at 360, 390, 768, 1024, 1280, 1440. **No horizontal overflow at 360.** Modals become bottom sheets on phones.
- **R16** Performance budgets (measure, report, hit or justify): first-load JS excluding lazy 3D ≤ 120 KB gzip; CSS ≤ 50 KB gzip; fonts ≤ 300 KB total woff2; all images with `width`/`height` + lazy loading; feed CLS < 0.05; Three.js loaded **only** when 3D explorer is selected.
- **R17** Maintainable and explainable: split `app.js` / `network.js` into plain ES modules under `public/js/` (no bundler required), each ≤ ~400 lines with a 3–5 line plain-English header comment saying what it does. No new frameworks. Write `docs/UI_ARCHITECTURE.md` (≤ 2 pages) explaining routing, state, API client and rendering so three students can defend every module.
- **R18** Tighten CSP: remove `unsafe-inline` for script attributes/styles where possible; no remote fonts, scripts or images at runtime.

### Testing
- **R19** All of these pass at the end: `npm run typecheck`, `npm test` (≥ 227 tests; **fix the harness** so it works from a clean checkout — the missing `mkdtemp` parent directory), `npm run test:browser`, `npm run test:beacon`, `npm run build` and the Vercel bundle build. Update selectors for the new DOM; **never delete or weaken a test to make it pass**. Add tests for: unified navigation, report wizard, matches scoping, claim → approve → handover → returned, profile update, R10 text scan, presenter-mode gating.
- **R20** Browser flows run in **Chromium and Firefox**.

---

## 6. Allowed backend changes (only these)

| ID | Change |
|---|---|
| B1 | Remove `verifyPrompt` from the **public** projection. Serve it only to a signed-in user who opens the claim dialog for that item. |
| B2 | Scope `GET /api/items/matches` to pairs where the requester owns the lost or found item (staff: all). Restrict `POST /api/items/matches/rescore` to the requester's own items (staff: all). Update tests. |
| B3 | Expose derived UI fields only: score band, a `distinctive` boolean, plain reason lists. **Do not change scoring.** |
| B4 | Human-readable notification title/body (server- or client-composed, whichever is simpler). |
| B5 | `PATCH /api/auth/me` for display name only. |
| B6 | Additive data bridge required by R2. |
| B7 | Curated seed + demo-mode wiring (R13). |
| B8 | Test-harness fix and CSP tightening (R18, R19). |

Anything else: log a justification in the decision log, keep it minimal, and add tests.

---

## 7. Out of scope (do NOT start; list under "Next round" in the report)

Matcher quality/calibration and image AI · identity verification and account recovery · hosting rehearsal / durable-DB / free-tier proof · API pagination and indexes · email outbox/retry · malware scanning · object storage.

---

## 8. Hard boundaries

- **MUST NOT** read, print, or modify `.env`, `data/*.db`, `uploads/`, or `.recovery-work/`. Use disposable databases for all runs and tests.
- **MUST NOT** rewrite git history, force-push, push, or skip hooks.
- **MUST NOT** add runtime network dependencies (CDN fonts/scripts/images). Self-host everything. New dependencies only if dev-time and justified in the decision log.
- **MUST NOT** leave dead files: delete legacy UI files only once the new UI fully replaces them and redirects exist.
- **MUST** keep Vercel (`vercel.json`, `api/` bundle) and Render (`render.yaml`) builds working.
- **MUST** preserve existing API paths used by tests, or update the tests in the same commit.

---

## 9. Phases (commit after each)

**P0 — Recon & baseline.** Create branch. Read the files in section 0. Run baseline `typecheck`, `test`, browser suites. Write the IA, the unification mechanism (R2) and the decision log skeleton into `docs/UI_REDESIGN_REPORT.md`.

**P1 — Design system.** Tokens (light/dark), self-hosted fonts incl. Bangla, icon sprite, illustration set, base + component CSS, `public/styleguide.html`, `docs/DESIGN_SYSTEM.md`. *Gate:* screenshot the styleguide at 360/1280 in both themes and fix every defect before moving on.

**P2 — Shell & core flows (real data).** Unified entry/router/redirects, header, bottom tab bar, auth dialogs, Home, Reports, Report detail, Report wizard, Matches, Claim, My Recovery, Inbox, Profile. B1–B5. *Gate:* end-to-end browser flow (report → match → claim → approve → handover → returned) passes on the new UI.

**P3 — Places & network.** Places, Place, Explorer fixes (labels, mobile 2D default, lazy 3D), Desk (staff), How it works, presenter mode (R11).

**P4 — Polish.** All states (4.3), microcopy pass against the mapping in section 2, motion, dark mode, a11y, performance, Chromium + Firefox, i18n structure (and toggle if achievable), dead-code cleanup, README update.

**P5 — Demo & presentation assets.**
- Curated seed (R13) + `npm run demo` that boots straight into the prepared story: *student loses a grey canvas backpack at Farmgate → finder posts it → possible match → claim with private proof → owner/finder approves → handover code → Returned.*
- `docs/DEMO_SCRIPT.md`: a 5–7 minute click-by-click walkthrough with exact commands, which persona to use at each step, what to say per screen, and a fallback if something fails.
- Final screenshots.

**P6 — Verify & report.** Run the self-review loop below, run all gates, write the report.

### Self-review loop (mandatory)
For every screen × viewport (360, 768, 1280) × theme (light, dark), open the screenshot and check:
1. alignment and spacing consistency · 2. truncation/overflow · 3. contrast · 4. visual hierarchy · 5. empty/long-text/Bangla rendering · 6. overlapping elements · 7. visible focus ring · 8. tap-target size · 9. no raw/dev strings · 10. brand and component consistency · 11. no placeholder blocks · 12. matches section 2 personality.

Log each defect with severity, fix, recapture. **Repeat until two consecutive full passes find zero P1/P2 visual defects.**

---

## 10. Definition of done

All of these are true, with evidence:
- Every R-ID passes; every D-ID is gone.
- Gates in R19 pass from a clean checkout.
- Zero console errors/warnings on every screen.
- Zero axe serious/critical violations, both themes.
- No horizontal overflow at 360 px.
- R10 text-scan test is green.
- `npm run demo` boots into the prepared story and `docs/DEMO_SCRIPT.md` was followed once end to end by you without failure.

---

## 11. Deliverables (tell me exactly where each is)

1. Working unified UI on branch `ui-redesign`.
2. `docs/UI_REDESIGN_REPORT.md` (≤ 3,000 words) containing: summary; final IA map; **decision log** (every ambiguity, the R2 mechanism, backend changes with reasons); table of **every R-ID and D-ID with pass/fail + evidence**; performance numbers vs budgets; test results; honest list of what you could not do or are unsure about; **Next round** list (section 7 items plus anything you discovered).
3. `docs/DESIGN_SYSTEM.md`, `docs/UI_ARCHITECTURE.md`, `docs/DEMO_SCRIPT.md`, `public/CREDITS.md`.
4. `docs/screenshots/final/` — every screen × 360/768/1280 × light/dark, named `screen-viewport-theme.png`, with `INDEX.md` (one-line critique each).
5. `docs/screenshots/final/final_screenshots.pdf` — one page per screen at 360 and 1280, light theme (add dark if tooling allows), so the owner can upload it for external review.
6. `docs/UI_REDESIGN_SOURCES.md` — full snapshots of: `tokens.css`, `components.css`, the shell HTML, the router, and two representative page modules (feed + report wizard). Redact any secret-like literal.

---

## 12. Final message to the owner

When finished, reply with: what changed in 10 lines or fewer; the three biggest risks; and the exact commands to run the demo. Nothing else.
