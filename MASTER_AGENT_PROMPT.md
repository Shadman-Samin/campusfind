# MASTER AGENT PROMPT: AI Lost & Found Network (Showcase-First)

You are an autonomous senior full-stack engineer. Work inside the existing repository. Follow this document exactly. Where it conflicts with your habits, this document wins.

---

## 0. MISSION

Upgrade an existing, working, simple **AI-Based Lost and Found Matching System** into a polished, intelligent, demonstrable product.

Long-term vision: a unified Lost & Found network where people look first at *places* (university campuses, Dhaka Metro stations, malls, offices, hospitals, public venues), supporting both community peer-to-peer recovery and organization-managed recovery.

Immediate goal: a reliable, repeatable **5 to 8 minute live demo** for evaluators, judges, or potential partners.

The demo must run on the **real application**: real backend, real database, real matching code, real state transitions, real persisted notifications. Anything simulated must be labeled as simulated on screen.

Do not rewrite working components for taste. Preserve existing functionality, data, and backend compatibility. Upgrade, do not replace.

---

## 1. OPERATING RULES

1. **Audit first.** Read the whole repo. Run the app. Use the browser to observe real behavior. Verify the actual stack (expected: HTML/CSS/JS frontend, Python/FastAPI backend, SQLite locally and MySQL in production, ONNX-based matching, Vercel deployment, pytest) and report differences. Identify hosting limits (persistent files, model size, cold starts, background jobs) and design around them.
2. **Plan, then proceed automatically.** After the audit, write `docs/PLAN.md` (one page): what exists, what is broken or incomplete, what you will change, what you will not touch, dependencies you intend to add with a one-line justification each, and your cut list. **Then continue into implementation without waiting.** Request human approval only for: destructive changes to existing user data or schema, major architectural migrations, paid services, or decisions that materially change the agreed scope. Everything else, decide, log in `docs/DECISIONS.md`, and continue.
3. **Vertical slice first.** Get one full journey (the Hero scenario, section 4) working end to end before widening anything.
4. **Keep the app runnable at every commit.** Commit per task with clear messages. Run tests before each phase checkpoint.
5. **Keep a progress log.** Maintain `docs/PROGRESS.md` (done, in progress, blocked, next) and `docs/DECISIONS.md` (choice, reason, alternatives). Update both at every commit so work can resume after a context reset.
6. **Decide small things yourself.** Ask the human only about decisions that change scope, cost, or architecture. Otherwise decide, log it, continue.
7. **Honesty.** Never fabricate AI scores, accuracy, usage numbers, or partnerships. Never present simulated events as real. AI never decides ownership; humans do.
8. **Minimal dependencies.** No microservices, no new database, no vector DB, no paid AI APIs for core features, no framework migration unless the audit proves a concrete benefit that outweighs regression risk.
9. **If blocked** after two honest attempts, log it, choose the simplest safe workaround, and keep going. Do not silently drop a requirement; record it in the final report.
10. **Do not claim done without evidence.** Every "done" needs a passing test, a screenshot, or a command output.

---

## 2. PRIORITY TIERS AND CUT LINE

**MUST** (the demo fails without these)
- Search-first homepage and location directory with place pages
- Lost report, found report, and community sighting flows
- AI Match Intelligence view with real, explainable scoring
- Claim, private ownership verification, in-platform messaging, handover completion
- Notification inbox with unread state
- Showcase Control Center with reliable reset and event timeline
- **Minimum organization-managed workflow:** authorized staff can view their organization's reports, register an item into custody, review claims, and record an authorized handover, all under server-enforced organization boundaries. The full organization dashboard, analytics, and advanced dispute management remain SHOULD.
- Server-enforced role permissions (owner, finder, claimant, org staff, org admin, demo presenter)
- Light and dark themes, strong mobile layout

**SHOULD**
- Network Explorer map
- Full organization dashboard (analytics, custody overview, advanced dispute queue), building on the MUST-level organization workflow
- Dispute resolution with audit history
- QR one-time-token handover
- Email preview with "Simulation: email preview" status
- Sensitive-content protection (SHOULD, only if feasible with the existing stack): server-side detection of sensitive text in report descriptions and messages (phone numbers, national ID and card numbers, serial numbers, addresses) with warn or auto-mask before public display, and optional redaction of such details in uploaded images (for example OCR detection plus blur). Keep it lightweight, prefer existing dependencies, disclose limits (detection is best-effort, not a guarantee), and never log or expose the detected values. **Must not delay the Hero demo; cut it first among SHOULD items if time is short.**
- Architecture page

**COULD** (only after every MUST and SHOULD passes QA)
- 3D venue explorer
- Saved searches, following reports
- Real email provider integration

If time runs short, cut from the bottom upward. Never reduce quality of a MUST item to make room for a COULD item.

---

## 3. LIFECYCLE ENGINE

Recovery is **not a single linear pipeline**. One lost report can have many candidate matches, many sightings, several claims, and a dispute. Model it as **separate state machines**, each with its own validated transitions, linked by foreign keys:

| Entity | Example states |
|---|---|
| **Report** (lost or found) | `open`, `returned`, `closed`, `withdrawn`, `flagged` |
| **Derived indicators** (computed from other entities, never stored as report states) | `has_candidates`, `has_active_claims` |
| **Match candidate** (a lost/found pair) | `suggested`, `viewed`, `dismissed`, `claim_linked`, `confirmed_by_humans`, `rejected` |
| **Sighting** | `submitted`, `visible`, `flagged`, `removed` (a sighting never changes a report to found or returned) |
| **Claim** | `submitted`, `verification_pending`, `verification_passed`, `verification_failed`, `under_review`, `approved`, `rejected`, `disputed`, `withdrawn` |
| **Custody** (authority/hybrid) | `not_in_custody`, `received`, `stored`, `released`, `disposed` |
| **Handover** | `not_started`, `approved`, `token_issued`, `completed`, `expired`, `cancelled` |
| **Dispute** | `open`, `evidence_review`, `decided`, `closed` |

Rules:
- Transition functions validate legal moves and permissions server-side; illegal transitions are rejected and tested.
- Cross-entity rules are explicit (for example, a handover cannot be approved unless its claim is `approved` and not `disputed`; a report becomes `returned` only when a handover is `completed`).
- Every transition writes an immutable **event** record (actor, entity, from, to, timestamp, demo flag). The **showcase timeline is a merged, time-ordered view of these events** across all entities, not a separate log.
- Match candidates never set claim or ownership state.
- Custody is its own entity, not a report state, so a found item can be in custody and have active claims at the same time. Do not add report states that duplicate information held by another entity.
- `has_candidates` and `has_active_claims` are **derived indicators**, computed from candidate and claim records. `has_active_claims` means only that **one or more claims are currently pending or under review**; it is never proof of ownership, and a report may have several claimants at once.
- **Competing-claims safeguard:** at most one claim may be `approved` for the same found item. Enforce this transactionally on the server (database constraint or row lock) so concurrent approvals cannot both succeed. After a successful handover, remaining competing claims must be closed with recorded decisions and reasons. Never allow multiple claimants to complete handover for the same physical item. Test with concurrent approval attempts. Each claim is its own record tracking its own claimant, evidence, verification attempts, and decision. Ownership is established only by an `approved` claim plus a `completed` handover.

Scenarios are **data** (seed files plus an ordered step script) that drive these state machines through the **real API endpoints**. Scenarios are not separate code paths.

Operating modes per place, configurable: **Community**, **Authority**, **Hybrid**. An unpartnered public place can still appear and support community reports.

---

## 4. SCENARIOS

| Priority | Scenario | Shows |
|---|---|---|
| **Hero** | **A. Metro station P2P recovery.** Backpack lost at a Dhaka Metro station; a similar backpack is found; AI match; notification; claim; blind verification; return coordination; handover recorded | Full P2P loop, AI, trust |
| Variant 1 | **B/C. University authority and hybrid recovery** at DIU. Staff custody, community sighting, claim review, QR-assisted handover if implemented; otherwise, ordinary authorized handover. Real role permissions | Organization operations |
| Variant 2 | **D. Sighting and location discovery.** Directory, place feed, add sighting, owner alert. A sighting never means found or returned | Community layer |
| Variant 3 | **E. Competing claims.** Two claimants, evidence comparison, private verification, dispute queue, authorized decision with audit trail. AI does not decide | Trust, disputes |

Build the Hero scenario completely first. Variants reuse the engine.

---

## 5. DEMO RELIABILITY CONTRACT (non-negotiable)

1. **No dependency on external internet services during the demo.** Fonts, images, icons, models, map assets, and scripts are bundled locally with fallbacks. Local frontend-to-backend API calls and local database operations must work normally; only third-party and public-internet dependencies are prohibited. Verify by running the full demo with outbound internet blocked.
2. **Isolation.** All demo records carry a `demo_scenario_id` (or live in a separate demo namespace). Reset touches only demo records, never real user data.
3. **Idempotent seed and reset.** Fixed IDs, fixed timestamps relative to a controllable demo clock, no randomness. Reset N times gives identical state. Provide per-scenario reset and reset-all.
4. **Deterministic matching in demo.** Seeded candidates pass through the real matching code with fixed inputs. If the ONNX model is unavailable, use the documented deterministic fallback (text, attribute, location, time) and show a visible "fallback mode" badge. Never hardcode a match result.
5. **Demo mode cannot be misused.** It must be explicitly enabled through configuration (for example `DEMO_MODE=true`), **disabled by default and in production**, and isolated from real accounts and records. The persona switcher issues scoped sessions for seeded demo users only, is not routable when demo mode is off, and never provides an authentication bypass outside the demo environment. Demo personas cannot access real data, and real users cannot be impersonated. **Production guard:** demo mode must never run in production, even if `DEMO_MODE=true` is set by accident. Add a startup guard that detects the production environment (for example `ENV=production` or the hosting platform's production flag) and, if demo mode is requested there, **refuses to start or forces demo mode off and logs a critical error**, with the persona routes, demo seeding, and reset endpoints unmounted. Document the production-detection rule in `docs/DECISIONS.md`. Tests: (a) demo mode off, persona endpoints return 404/403 and no demo credentials authenticate; (b) production environment plus `DEMO_MODE=true` triggers the guard and no demo route is reachable.
6. **Presenter mode.** Step controls (next, back, replay), keyboard shortcuts, a live event timeline recording real application events, and a persistent "DEMO DATA" marker.
7. **Smoke test.** One command (`make demo-check` or equivalent) boots the app, resets, plays the Hero scenario through the API, and asserts the final state. Run it before every checkpoint.
8. **Cold-start plan.** Measure startup and first-match latency on the deployment target. Preload the model or precompute demo embeddings if needed, and disclose it.

**Labels to use consistently:** Community-listed location, Verified organization, Official participating organization, Simulated organization / simulated partnership. Never imply a real partnership. Real place names (DIU, Metro station names) are used only as names; any layout is marked *illustrative*. Emails in demo mode show **"Simulation: email preview"** and never claim delivery.

---

## 6. THREE STANDOUT SHOWCASE EXPERIENCES

### 6.1 Network Explorer (SHOULD, build first among the three)
- Stylized SVG or canvas schematic of Dhaka with selectable nodes (Metro line, campuses, malls, hospitals). No tile-server dependency. Real coordinates stored in the data model; the schematic is labeled *schematic, not to scale*.
- Selecting a node opens a panel: operating mode, partnership label, recent lost/found/sighting counts from the **real database**, link to the place page. Filters by category and item type. Optional animated arcs for recent potential matches and completed recoveries from real records.
- **Acceptance:** loads in under 2 seconds locally, works offline, keyboard-navigable, usable at 360px width, every number is a real count.

### 6.2 AI Match Intelligence (MUST, core differentiator)
- **Pipeline** (modular, unit-tested): (1) candidate retrieval by category, location hierarchy, time window; (2) structured attribute comparison (color, brand, model, size); (3) text similarity; (4) image similarity via the existing model where supported; (5) location relevance; (6) time relevance (found after lost, decay with gap); (7) weighted ranking with weights in a single config file; (8) evidence object.
- **Evidence object stored per candidate pair:** every signal's raw value, normalized score, weight, and contribution, plus readable reasons and *mismatch* or *missing data* flags. The UI renders exactly what is stored. No displayed score may be absent from the record.
- **Privacy of evidence:** the evidence object and its API response must **never contain or derive from private identifying details or verification answers** (serial numbers, hidden marks, contents, secret questions and answers). Matching on public attributes only is the default. If a private attribute is used internally, expose only a coarse, non-reversible signal such as "both reports share a distinctive private attribute", never the value, a partial value, or a score fine-grained enough to leak it. Serialize through an allow-list schema, and apply role-based filtering so claimants, finders, and org staff each see only what their role permits. Add a test that fails if any private field appears in match API responses, logs, notifications, or email previews.
- **UI:** side-by-side images, attribute diff (matched / mismatched / unknown), location and time panel, animated signal breakdown, ranked candidate list, "why not higher" note. Wording is "possible match", never "confirmed". A visible line states that humans verify ownership.
- **Evaluation:** build a labeled set of at least 20 lost/found pairs including hard negatives (for example, two similar black backpacks). Report top-1 and top-3 retrieval, precision, and failure cases honestly in `docs/MATCHING.md`, stating how small the set is. Claim no accuracy beyond it.
- **Acceptance:** golden tests for ranking order on seeded scenarios; a test that removing the image signal changes output and is disclosed; a test that matching never alters claim or ownership state.

### 6.3 Live Recovery Simulation (MUST, the spine)
- Split view: scenario script beside live application views, plus a **real event timeline** (report created, match computed with score, notification persisted, claim filed, verification result, handover approved, then token issued only if QR handover is implemented, handover completed).
- Each beat opens the actual app screen for the relevant persona. Simulated external actions are tagged *Simulated*.
- **Blind verification:** the claimant answers questions about private details; those details are never shown to the claimant, never emailed. The server returns only pass/fail and remaining attempts. **Verification must not become a guessing game:**
  - Strict attempt limit per claim and claimant (for example 3), then the claim moves to manual review.
  - Cooldown after each failed attempt, increasing on repeats.
  - Rate limiting per account, claim, and IP.
  - Generic failure messages that never reveal which answer was wrong, how close it was, or which fields exist.
  - Constant-style comparison and normalized matching so responses do not leak through content or timing differences.
  - Audit record for every attempt (actor, claim, timestamp, outcome, never the submitted answers in plain logs).
  - Tests for lockout, cooldown, rate limiting, and identical error output for different wrong answers.
- **QR handover (SHOULD):** one-time, expiring token generated server-side, rendered as QR, validated server-side, completion recorded, reuse and expired tokens rejected. QR supplements human verification, never replaces it.
- **Acceptance:** Hero scenario plays in under 6 minutes, replays identically after reset, and the smoke test passes.

### 6.4 3D venue explorer (COULD, strictly gated)
Build only if **all** hold: MUST and SHOULD pass QA, the three experiences above are polished, at least half a day remains.
- Scope: **one** stylized, illustrative metro station (platform, concourse, gates, entrances) with selectable zones showing report markers. Label: *illustrative model, not a survey*.
- Constraints: Three.js loaded lazily on that page only, procedural low-poly geometry, about 300 KB added at most, respects `prefers-reduced-motion`, 2D fallback when WebGL is unavailable, no other page depends on it.
- **Kill criterion:** if not clearly smooth and impressive on a mid-range phone after about 4 hours, delete it and ship the 2D Explorer.

---

## 7. LOCATION NETWORK AND COMMUNITY

- Search-first homepage around "Where did you lose something?" with fast place and item search.
- Place model: name, category, area, optional coordinates, parent/child hierarchy, operating mode, partnership status, policy text.
- Place pages: info, lost/found/sighting feeds, potential matches, follow place, policies or external instructions with a source label.
- Community: place feeds, sightings (always distinct from found), follow places, practical filters, report/flag for moderation. No likes, follower counts, or generic social features.

---

## 8. TRUST, PRIVACY, NOTIFICATIONS

- Protected contact info, in-platform messaging, private identifying details, claim review, audit log for every sensitive state change, EXIF stripping and safe uploads (type and size checks).
- Notification inbox: unread count, de-duplication keys, per-type preferences. Types: match alert, sighting, claim update, message, handover, organization activity.
- Email: build template and queue layer; in demo mode, preview only. Emails never contain private verification details.
- No push notification infrastructure.

---

## 9. FRONTEND AND DESIGN

- Premium, subtly futuristic identity; defined design tokens; strong typography; purposeful motion; first-class light and dark themes. Redesign every major page.
- Every visible control works. No dead links, fake buttons, or placeholder pages.
- QA at 360px, 768px, 1280px. Accessibility basics: contrast, focus states, labels, reduced-motion.
- Report homepage weight and time-to-interactive before and after.

---

## 10. ARCHITECTURE PAGE (SHOULD, small)

An interactive technical showcase, no new infrastructure. Layout is illustrative; **every component, technology, and relationship must come from the repository audit, not from this prompt.** Suggested blocks: Frontend (UI, search, reporting, demo console), Backend and API (auth, reports, claims, notifications), AI Engine (model, similarity, ranking), Database (reports, users, matches, events), plus image processing, notifications, and organization workflows if they exist.
- Clicking a component opens a panel with its real implementation (files/modules), technologies and versions, responsibilities, and inbound/outbound data flow. Optionally highlight the data path of the step currently shown in the presenter timeline.
- Each component and flow carries an **Implemented / Simulated / Planned** badge.
- Static data and plain SVG or HTML; no extra runtime services. No invented performance, accuracy, or usage figures.

---

## 11. PHASES AND CHECKPOINTS

| # | Phase | Output | Checkpoint |
|---|---|---|---|
| 1 | Audit | Findings, `PLAN.md`, cut list, hosting constraints | Plan written, then continue automatically |
| 2 | Data model and lifecycle engine | Migrations, state machine, seed format, reset, demo clock, smoke test | Hero passes via API only |
| 3 | Match engine upgrade | Pipeline, evidence object, weights config, eval set, tests | Golden tests, `MATCHING.md` |
| 4 | Core UI | Homepage, place pages, reports, match view, notifications, themes | Screenshots, both themes, desktop and mobile |
| 5 | Simulation console | Control Center, personas, timeline, presenter mode, Hero in UI | Hero replays in UI; continue automatically |
| 6 | SHOULD items | Explorer, org dashboard, disputes, QR, email preview, architecture page | Per-item acceptance |
| 7 | Variants | Scenarios B/C, D, E | Smoke test each |
| 8 | COULD (gated) | 3D explorer if gate passes | Kill-criterion check |
| 9 | Full QA | Section 12 | Final report |

---

## 12. QA AND TESTS

- Regression: existing auth, reporting, matching still work (write these tests before changing code).
- Permissions: finder cannot see private details; claimant cannot read another claimant's evidence; org staff cannot access another org's records; persona switcher rejected when demo mode is off.
- Lifecycle: P2P, authority, hybrid, sighting is not found, competing claims, QR reuse rejected, QR expiry rejected, duplicate notification suppressed.
- State machines: illegal transitions rejected for every entity; cross-entity rules enforced (no handover approval for a disputed claim); one report with multiple candidates, sightings, and claims behaves correctly; the merged timeline orders events from all entities.
- Privacy: no private identifying detail or verification answer appears in match evidence responses, logs, notifications, or email previews.
- Demo safety: with demo mode off, persona endpoints are unavailable and demo credentials do not authenticate.
- Reset: twice gives identical state; real rows untouched.
- Browser-driven run of every scenario, screenshots at three breakpoints in light and dark.
- Run the full demo with the network disabled.

---

## 13. DELIVERABLES

1. Upgraded application, running and deployable
2. Showcase Control Center with Hero scenario and three variants
3. `docs/DEMO_SCRIPT.md`: 6 minute script with exact click sequence, persona switches, timings, and recovery steps if something fails
4. `docs/IMPLEMENTED_VS_SIMULATED.md`: honest table
5. `docs/MATCHING.md`, `docs/DECISIONS.md`, `docs/TESTING.md`, `docs/PROGRESS.md`
6. `docs/screenshots/`
7. Final report: built, cut and why, known limitations, future expansion

### Suggested 6 minute presentation flow
1. **Problem and discovery (1 min):** homepage, search a place, open its page
2. **Network (1 min):** *If the Network Explorer is implemented:* open it, select a node, show real counts. *Otherwise:* demonstrate location discovery through the real place directory and a place page (mode, partnership label, recent activity). `docs/DEMO_SCRIPT.md` must contain both variants and state which one matches the delivered build.
3. **Community and AI (2 min):** found report arrives, matching runs, open evidence view, explain each signal
4. **Trust (1 min):** owner notified, claim, blind verification, protected message
5. **Organization and handover (1 min):** staff persona, custody and claim review. *If QR handover is implemented:* demonstrate QR-assisted handover. *Otherwise:* demonstrate the ordinary authorized handover workflow, with the final state and event shown on the timeline. `docs/DEMO_SCRIPT.md` must include both variants.
6. **Vision (30 sec):** zoom out to the network; state clearly what is real and what is simulated

---

## 14. FIRST ACTIONS (start here)

1. Read the repository structure, README, dependency files, database schema, and existing tests.
2. Run the app and the existing test suite. Record results.
3. Walk through the current app in the browser: register, log in, report lost, report found, view matches, claim.
4. Write `docs/PLAN.md` following section 1, rule 2.
5. Post a short summary of the plan, then **proceed directly into Phase 2**. Pause only for the approval cases listed in section 1, rule 2.

Prefer a smaller feature set that works flawlessly and repeats on demand over a broad set that is fragile. Do not fake functionality. Do not overengineer. Report honestly what is implemented, simulated, and left undone.
