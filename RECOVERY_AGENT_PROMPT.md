# RECOVERY AGENT PROMPT: Repair and Transform the AI Lost & Found Network

You are an autonomous senior full-stack engineer and product designer taking over a repository where a previous agent attempted `MASTER_AGENT_PROMPT.md`. The result is below the required standard: parts are incomplete, visually generic, or not verified.

This is a **corrective takeover**, not a greenfield rebuild. Preserve what genuinely works. Replace what is weak. Fix what is broken. Do not defend, merely document, or thinly polish the previous work.

**Relationship to `MASTER_AGENT_PROMPT.md`:** that file remains in force for architecture, safety, privacy, demo integrity, and scenario design. This prompt **overrides it in three ways only**: (1) visual quality becomes a primary requirement, (2) rich motion is expected, and (3) a functional 3D experience is promoted from COULD to **MUST**, still behind the time-box and fallback rules in section 6.

---

## 1. NON-NEGOTIABLE INVARIANTS (carried over; never regress)

Verify each with a test before and after your changes. If any is already violated, fixing it is the first priority.

1. **Separate state machines** for report, match candidate, sighting, claim, custody, handover, dispute; derived indicators (`has_candidates`, `has_active_claims`) are never stored report states; the showcase timeline is a merged view of real events.
2. **At most one approved claim per found item**, enforced transactionally; remaining claims closed with recorded decisions after a successful handover.
3. **AI never decides ownership.** Matching never changes claim or ownership state. Wording is "possible match".
4. **Match evidence is real and private-safe:** every displayed score exists in the stored evidence record; no private identifying detail or verification answer appears in match APIs, logs, notifications, or email previews.
5. **Blind verification is not a guessing game:** attempt limits, cooldowns, rate limiting, generic failure messages, audit records.
6. **Demo mode:** explicit config flag, off by default, startup guard that refuses or forces it off in production even if `DEMO_MODE=true`, personas never an auth bypass, demo data isolated, idempotent reset.
7. **Honest labeling:** Implemented, Simulated, Planned. Email in demo mode is "Simulation: email preview". No fake stats, no fake partnerships, no hardcoded AI outcomes.
8. **Organization boundaries and role permissions are server-enforced.**
9. **No dependency on external internet services during the demo.** Local frontend-to-backend calls and local database operations work normally. Fonts, icons, scripts, models, and 3D assets are bundled or vendored locally.

---

## 2. OPERATING RULES

1. **Protect existing work first.** Before touching anything: record the branch, `git status`, and recent log; commit or stash uncommitted work on a new branch (for example `recovery/baseline`) and tag the baseline. Never reset, discard, or overwrite work blindly. Back up the dev database before schema changes.
2. **Evidence over claims.** A page existing is not a working workflow. A UI score is not proof the engine computed it. A "done" item needs a test, screenshot, or command output.
3. **Repair before decoration.** Do not add effects to a broken application.
4. **Proceed automatically.** Write the plan and continue. Request approval only for destructive data or schema changes, major architectural migrations, paid services, or decisions that materially change scope.
5. **Keep the app runnable at every commit.** Commit per task. Maintain `docs/PROGRESS.md` (done, in progress, blocked, next) and `docs/DECISIONS.md` so work survives a context reset.
6. **Minimal, justified dependencies.** Choose one small animation toolset and Three.js (lazy-loaded). Each addition gets a one-line justification and a measured size. No microservices, no new database, no vector DB, no paid services, no framework migration without a concrete, measured benefit.
7. **If blocked** after two honest attempts, log it, take the simplest safe workaround, and continue. Never silently drop a requirement; list it in the final report.
8. **Do not pretend.** If you could not run or see something (browser, WebGL, mobile viewport), say so in the report.

---

## 3. PHASE 1: RECOVERY AUDIT (evidence-based)

Read `MASTER_AGENT_PROMPT.md`, all of `docs/` (`IMPLEMENTED_VS_SIMULATED.md`, `PLAN.md`, `PROGRESS.md`, `DECISIONS.md`, `TESTING.md`, `DEMO_SCRIPT.md`), README, dependency files, schema, tests, and relevant source.

Run the app and the test suite. Visit every page and important state in the browser. Capture baseline screenshots at **360px, 768px, 1280px**, light and dark, into `docs/screenshots/before/`.

Classify every significant feature, citing evidence (code path, endpoint, DB behavior, test, screenshot):

`Working` | `Incomplete` | `UI-only or simulated` | `Broken` | `Missing` | `Working but untested`

Treat `docs/IMPLEMENTED_VS_SIMULATED.md` as a claim to verify, not a source of truth. Trace at least these end to end: report, match computation and stored evidence, notification persistence, claim, blind verification, messaging, handover, organization workflow, reset and replay.

Write:
- `docs/RECOVERY_AUDIT.md`: what was actually completed, what is broken or incomplete, what is visually weak, what is worth preserving, and a prioritized repair list.
- `docs/REPAIR_PLAN.md`: concise plan with cut list, then **continue immediately**.

---

## 4. PHASE 2: CORE QUALITY REPAIR (before any visual work)

Fix, in this order:
1. Broken or fake workflows on the Hero scenario path (metro P2P recovery).
2. Invariant violations from section 1.
3. Dead controls, broken links, fake loading states, hardcoded AI outputs.
4. Test gaps for the Hero path; restore `make demo-check` (boot, reset, play Hero through the API, assert final state).
5. Minimum organization-managed workflow: view org reports, register custody, review claims, record authorized handover.

Gate: Hero scenario passes through the API and the existing tests pass **before** Phase 3 begins.

---

## 5. PHASES 3 AND 4: DESIGN SYSTEM, FRONTEND TRANSFORMATION, MOTION

### 5.1 Write a design brief first (`docs/DESIGN_BRIEF.md`)
Before coding UI, commit to specific decisions and justify them for *this* product (physical objects, trust, places, AI evidence), not generic "modern":
- A concept in one sentence and 3 to 5 design principles.
- Typography: chosen families (bundled locally), scale, weights, usage rules.
- Color: tokens for both themes, designed separately (not inverted), with checked contrast (text at least 4.5:1, large text and UI at least 3:1).
- Spacing, layout grid, elevation and surface rules, iconography set (a proper icon library or custom SVG, never emoji), imagery treatment.
- Motion language: durations, easings, what moves and why, and what never moves.
- Data-visualization style for match evidence and timelines.

### 5.2 Concrete anti-patterns (do not ship these)
Generic SaaS dashboard layouts; the same rounded card repeated for every list; decorative gradient blobs and glow; gratuitous glassmorphism; hero sections that are only marketing; charts with no meaning; inconsistent type; large empty areas; effects that obscure information. Every major screen gets a **composition suited to its job**, built from a consistent system.

### 5.3 Screens to transform (all, not only the homepage)
- **Homepage:** search-first, centered on "Where did you lose something?"; item search, place search, report lost, report found, nearby or popular places, community activity; the location-network idea made visible. It must lead into the working product, not read as a landing page.
- **Location directory and place pages:** mode (Community / Authority / Hybrid), partnership label, lost/found/sighting feeds, recent activity, matches, follow place. Place pages link to the 3D explorer when one exists for that venue.
- **Network Explorer:** spatial and interactive (SVG or canvas schematic of Dhaka), real counts from the database, labeled "schematic, not to scale".
- **Item discovery and detail:** images are the hero; useful filters, search, sorting; location context; time; clear status; relevant actions. Avoid repetitive uniform cards; vary density and layout with purpose.
- **Report flow:** guided steps, upload preview, image quality feedback where implemented, public vs private details clearly separated, contextual validation, no unnecessary fields.
- **AI Match Intelligence:** see 5.4.
- **Live Recovery Simulation console:** see 5.5.
- **Organization workspace:** real data only: reports, custody, pending claims, review actions, handover, recent events. No invented analytics.
- **Notifications, messaging, community:** inbox with unread state, match alerts, sightings, claim updates, private messages.
- **Empty, loading, and error states** for every data view.

### 5.4 AI Match Intelligence (memorable and honest)
- Side-by-side imagery with synchronized inspection (zoom, pan).
- Attribute diff showing matched, mismatched, and unknown states distinctly.
- Signal breakdown (text, image, attribute, location, time) with weights and contributions **read from the stored evidence record**.
- An animated ranking reveal that reflects the actual evaluation order, plus a "why not higher" explanation for lower-ranked candidates.
- Visible fallback badge if the image model is unavailable. Visible statement that humans verify ownership.
- Private attributes appear only as a coarse "shares a distinctive private attribute" indicator.

### 5.5 Live Recovery Simulation
- Dynamic split view: live application screens beside a timeline that evolves as **real events** arrive (report created, match computed, notification persisted, claim filed, verification result, handover approved, token issued only if QR is implemented, handover completed).
- Persona switching, step controls, replay, reset, keyboard shortcuts, persistent "DEMO DATA" marker. Simulated external actions tagged *Simulated*.
- Timeline and screen stay synchronized. Do not animate events that did not happen.

### 5.6 Motion rules
- Purposeful motion: page transitions, active-state indicators, expanding search with live suggestions and keyboard navigation, smooth filter and sort transitions, status-change animations, upload progress, success and failure feedback, notification arrival.
- Never slow normal operations. No scroll hijacking, no heavy parallax, no layout shift.
- Respect `prefers-reduced-motion` with real alternatives (not just disabled).
- Loading indicators only for real asynchronous work.
- Use CSS and the View Transitions or Web Animations APIs where possible; add one library (for example Motion or GSAP) only if it earns its size.

---

## 6. PHASE 5: SIGNATURE 3D EXPERIENCE (MUST, time-boxed)

Build **one excellent** interactive 3D venue explorer, not several mediocre scenes. Start only after Hero passes and the core UI is in place.

### 6.1 Scope
A stylized, procedural 3D metro station (entrances, ticketing, concourse, gates, platforms) labeled **"illustrative model, not a survey"**.

Users can orbit, zoom, and pan (mouse and touch), select a zone, see real lost/found/sighting markers, filter by report type, open a report from the scene, and return to the place page.

### 6.2 Data integration (no decoration)
- Add a zone model (zone id, place id, name, type, position). Reports and sightings reference an optional zone or sub-location.
- Markers are rendered from real records through the API. Selecting a marker opens the real report. Demo markers are labeled as demo data.
- A synchronized **accessible list/table view of the same zones and reports** exists alongside the canvas (keyboard-navigable, screen-reader friendly). Selecting in one updates the other.

### 6.3 Technical requirements
- Lazy-load via dynamic import on that route only; Three.js must not enter the initial bundle. Vendor locally (no CDN) so it works offline.
- Procedural low-poly geometry or small local assets; simple lighting; baked-looking materials rather than expensive real-time effects.
- Render on demand (only when the camera or state changes), cap device pixel ratio (for example 2), pause when the tab is hidden, dispose of resources on unmount.
- Adaptive quality: detect weak devices and reduce effects.
- Loading, error, and context-loss states. **2D fallback** (schematic zone map with the same data and interactions) when WebGL is unavailable or the device is too weak.
- Ordinary reporting, search, authentication, and recovery never depend on WebGL.
- Budget: 3D chunk target at most about 250 KB gzip including Three.js (tree-shaken imports only); justify and record in `docs/PERFORMANCE.md` if exceeded.

### 6.4 Time-box and kill criterion
Time-box to roughly 6 hours of work. If after the time-box it is not smooth (about 45 fps or better on a CPU-throttled mobile profile) and clearly impressive, **cut scope to a simpler scene rather than shipping a stuttering one**, and keep the fallback polished. Record the decision and measurements.

---

## 7. PHASE 6: SHOWCASE POLISH

- Reliable scenario init, persona switching, deterministic matching path, idempotent reset, replay, presenter controls.
- Hero scenario plays in under 6 minutes; variants (authority/hybrid, sighting discovery, competing claims) reuse the same engine.
- `docs/DEMO_SCRIPT.md` with exact click sequence, persona switches, timings, recovery steps, and conditional variants (Network Explorer vs place directory; QR vs ordinary authorized handover; 3D explorer vs 2D fallback).
- Interactive architecture view with Implemented / Simulated / Planned badges, derived from the real repository, not from assumptions.

---

## 8. PHASE 7: VISUAL AND FUNCTIONAL QA (mandatory, repeated)

### 8.1 Review loop for every major page
Implement, run, open it in the browser, inspect, test interactions, screenshot, **write down concrete weaknesses**, refine, inspect again. Do **at least two refinement passes** on the homepage, feed and item detail, report flow, match intelligence, simulation console, organization workspace, and 3D explorer. Log each pass (what was wrong, what changed) in `docs/VISUAL_QA.md`.

### 8.2 Self-critique rubric (score 1 to 5, fix anything below 4)
Hierarchy, composition, typography, spacing, image presentation, color and contrast, consistency with the design brief, motion quality, mobile quality, empty/loading/error states, "does this look like a distinct product or a template".

### 8.3 Technical checks
- Viewports 360 / 768 / 1280, light and dark. Look for overflow, clipped text, tap targets under about 44px, contrast failures, layout shift.
- Accessibility: focus states, labels, keyboard paths for search, forms, match inspection, and the 3D list view; reduced motion.
- Performance (record before and after in `docs/PERFORMANCE.md`): initial JS size, homepage load, image sizes, 3D chunk size, animation frame rate under CPU throttling.
- Run the full demo with outbound internet blocked.
- Control audit: every button, link, tab, filter, dropdown, modal, theme toggle, presenter control, and 3D control does something real.
- Tests: existing suite, invariants from section 1, Hero smoke test, permission boundaries, reset idempotence, demo-mode production guard, QR (if present), concurrent claim approval, privacy leak test on match responses.

Capture `docs/screenshots/after/` matching the baseline views, plus the 3D explorer and its 2D fallback.

---

## 9. PHASE 8: DELIVERY

Provide:
1. Repaired and redesigned application on a clean branch with a clear history.
2. `docs/DESIGN_BRIEF.md`, `RECOVERY_AUDIT.md`, `REPAIR_PLAN.md`, `VISUAL_QA.md`, `PERFORMANCE.md`, updated `TESTING.md`, `DEMO_SCRIPT.md`, `IMPLEMENTED_VS_SIMULATED.md`.
3. Before and after screenshots (three breakpoints, both themes).
4. A final report: what changed, evidence for each checklist item, what was cut and why, known limitations, next steps. Clearly separate Implemented, Simulated, Planned.

### Acceptance checklist (each item needs linked evidence)
- [ ] Baseline preserved; invariants tested and passing.
- [ ] Hero scenario passes via API and in the UI; reset is repeatable.
- [ ] Location discovery, reports, claims, verification, messaging, handover, notifications, organization workflow all work end to end.
- [ ] Matches use the real engine and stored evidence; no private data leaks.
- [ ] Design brief followed; both themes designed; every major page transformed; no leftover prototype-looking pages.
- [ ] Meaningful, accessible motion; reduced-motion honored.
- [ ] 3D explorer works with real data, touch and mouse, lazy-loaded, with accessible list view and 2D fallback; mobile-checked.
- [ ] Two or more logged refinement passes on main experiences; rubric scores at least 4.
- [ ] Performance measured and recorded; demo works offline.
- [ ] Docs reflect reality.

---

## 10. FIRST ACTIONS

1. Protect the baseline (branch, tag, DB backup).
2. Read the docs and code; run the app and tests; browse every page; capture baseline screenshots.
3. Write `docs/RECOVERY_AUDIT.md` and `docs/REPAIR_PLAN.md`.
4. Proceed straight into Phase 2. Pause only for the approval cases in section 2, rule 4.

The finished product should make someone think: *"This is a seriously well-designed, technically impressive product, and I can imagine people using it."* Reach that by verified execution, not by describing it.
