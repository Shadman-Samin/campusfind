# UI, THEME, MOTION & 3D SPECIFICATION (STRICT)

Companion to `RECOVERY_AGENT_PROMPT.md` and `MASTER_AGENT_PROMPT.md`. Where this file is more specific about visual design, motion, or 3D, **this file wins**. Safety, privacy, demo-integrity, and state-machine rules in the other prompts still apply.

**Rules of language:** MUST and NEVER are mandatory. Values marked *starting point* may be adjusted only to satisfy a stated check (contrast, size budget, frame rate), and every adjustment is recorded in `docs/DESIGN_BRIEF.md`.

---

## 1. IDENTITY (do not substitute your own concept)

**Concept: "Beacon."** A lost item sends out a signal; the platform listens across places. Recurring motif: a **location pin with concentric ping rings**. Tone: calm, precise, trustworthy; warm on light theme, nocturnal on dark theme. Not playful, not corporate-blue, not neon.

1. The ping-ring motif appears in exactly these places: logo mark, Network Explorer node activity, match-found moment, empty states (static version), and the 3D marker highlight. NEVER use it as generic decoration.
2. NEVER use: purple or blue-to-purple gradients, glow halos behind cards, glassmorphism, decorative blobs, emoji as icons, stock illustration packs, identical uniform card grids for all lists.
3. Icons: one consistent outline icon set, 1.5px stroke, 24px grid (for example Lucide, vendored locally). One size ramp only: 16, 20, 24.

---

## 2. DESIGN TOKENS (single source of truth)

Create one tokens file (`tokens.css` with CSS custom properties, or the repo's equivalent). **No hard-coded colors, font sizes, spacing, radii, or durations anywhere else.** Add a lint or grep check in CI that fails on raw hex values outside the tokens file.

### 2.1 Typography (bundle all as local WOFF2; no external font requests)
| Role | Family | Use |
|---|---|---|
| Display | **Bricolage Grotesque** (variable) | Headlines, place names, large numerals |
| Body/UI | **Instrument Sans** (variable) | All UI text, forms, buttons |
| Data | **JetBrains Mono** | IDs, timestamps, scores, event timeline, token strings |

- Scale (px / line-height): 12/16, 14/20, 16/24, 18/26, 22/28, 28/34, 36/42, 52/56, 72/76. Mobile reduces the two largest steps by about 25 percent.
- Weights allowed: 400, 500, 600 (body); 600, 700 (display). Letter-spacing on display at least -0.02em.
- `font-display: swap`, subset to Latin plus **Bengali** (the product serves Bangladesh); include a Bengali-capable fallback stack (for example Noto Sans Bengali, vendored). Verify Bengali text renders in report titles and descriptions.
- Numbers in data views use tabular figures.

### 2.2 Color (*starting point*; verify contrast, adjust, record)
Semantic roles are fixed; hex values may be tuned.

| Token | Dark ("Night Platform") | Light ("Warm Paper") |
|---|---|---|
| `--bg` | #0B0F14 | #F6F3EE |
| `--surface` | #121820 | #FFFFFF |
| `--surface-raised` | #19212B | #FBF9F5 |
| `--border` | #263140 | #E2DCD2 |
| `--text` | #E8EEF5 | #14181D |
| `--text-muted` | #8FA0B3 | #5B6672 |
| `--lost` (amber) | #FF9F1C | #B85F00 |
| `--found` (teal) | #2EC4B6 | #0B7F75 |
| `--sighting` (blue) | #5AA9FF | #1A62C2 |
| `--match` (lime) | #B8F25B | #3F6B0A |
| `--danger` | #FF5C5C | #C62828 |
| `--focus` | #FFD166 | #1A62C2 |

Rules:
1. Report type is encoded by **color + icon + text label** together, never color alone.
2. Primary action color is `--lost` on dark and `--text` (near-black button) on light; secondary actions are outlined. Only one primary action per view.
3. Each theme is hand-tuned. Dark theme uses elevation by lightness steps and 1px borders, not shadows. Light theme uses soft shadow on raised surfaces only.
4. **Contrast check (automated, run in CI):** body text at least 4.5:1, text of 18px+ or UI components at least 3:1, in both themes, on every surface the token is used on. Fail the build on violations.
5. Theme: respect `prefers-color-scheme` on first load, persist user choice, no flash of wrong theme (set theme before first paint).

### 2.3 Spacing, radius, elevation
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96. Nothing else.
- Radius: `--r-sm` 4, `--r-md` 8, `--r-lg` 14. Pills only for status chips and filter chips. Images use `--r-sm`.
- Elevation levels: 0 (flat), 1 (raised surface), 2 (popover/modal). Nothing else.
- Layout: 12-column grid, max content width 1280px, gutters 24 (desktop) and 16 (mobile). Tap targets at least 44x44px.

---

## 3. SCREEN COMPOSITIONS (each screen has ONE defined structure)

Every screen below MUST include designed empty, loading (skeleton matching final layout), and error states.

**3.1 Homepage**
- Desktop: left 7 columns = headline "Where did you lose something?" (display 72), directly under it one **omnibox** (searches places and items; grouped suggestions "Places" / "Items"; arrow-key navigation; Enter opens result; `/` focuses it). Under the omnibox: three action buttons (Report lost, Report found, Browse places). Right 5 columns = live **signal map** (section 4.1) fed by real recent reports.
- Below the fold: (a) "Recently reported near popular places" as an **image-first strip** (horizontal scroll, snap), (b) "How recovery works" as a 4-step horizontal sequence with real state names and one real example, (c) community activity list.
- Mobile: headline, omnibox, actions, then signal map (height 280px), then strips.
- NEVER add a marketing hero image, feature-icon grid, testimonial block, or pricing section.

**3.2 Place directory and place page**
- Directory: search plus category filter chips; results as a list with mode badge (Community / Authority / Hybrid) and partnership label; a toggle switches to the Network Explorer view.
- Place page: header band with name, category, area, mode, partnership label; two-column body: left = tabs (Lost, Found, Sightings, Matches), right sticky = place info, policies with source label, follow button, and **"Explore in 3D" button when zones exist** (else hidden).

**3.3 Item feed**
- Image-first **mosaic**: two tile sizes only (feature 2x2 for items with strong photos and recent activity, standard 1x1). Tile = image, type chip (color + icon + label), title, place, relative time. No more than two lines of text per tile.
- Desktop filter rail on the left (type, category, color, place, date range); mobile uses a bottom sheet. Sort control top right. Filters update the list with animated reflow (section 5).

**3.4 Item detail**
- Left 7 columns: image gallery (main image, thumbnails, zoom on click). Right 5 columns sticky panel: status chip, facts as a definition list (category, color, brand, place, time), mini location map, primary action, secondary actions. Below: item **event timeline** (real events) and, if the viewer is permitted, candidate matches.
- Private details never render here for unauthorized roles.

**3.5 Report flow**
- Four steps with a visible stepper: **1 What** (type, category, title) → **2 Where and when** (place, sub-location or zone, date, approximate time) → **3 Photos** (upload, preview, remove, quality hint if implemented) → **4 Private details** (clearly separated, labeled "Never shown publicly"). Right column shows a live preview of the public card. Inline validation per field; progress saved on step change; success state with next-action links.

**3.6 AI Match Intelligence**
- Top: ranked candidate rail (rank number, thumbnail, overall score from stored evidence, fallback badge if applicable).
- Main: split compare. Left = lost report, right = found candidate, with synchronized zoom and pan. Between them a vertical **signal spine**: one row per signal (attribute, text, image, location, time), each showing the stored raw value, normalized score, weight, and contribution, plus a matched / mismatched / unknown marker (icon + label).
- Below: "Why this ranking" and "Why not higher" text built from stored evidence flags. Fixed line: "This is a suggestion. People verify ownership."
- Private attributes appear only as "Shares a distinctive private attribute".

**3.7 Simulation console**
- Three zones: left script rail (steps, current step highlighted, Next/Back/Replay/Reset), center live application view for the active persona, right **event timeline** (real events, monospace timestamps, entity-colored markers). Bottom presenter bar: persona switcher, demo clock, "DEMO DATA" badge (always visible), keyboard hints.
- Timeline entries animate in only when a real event is received.

**3.8 Organization workspace**
- Denser than public pages (visually distinct). Three-pane layout: queue (reports, custody, claims; with counts from real data) | detail | actions and audit history. Table-style rows with 40px height, keyboard navigation between rows. No invented analytics.

**3.9 Notifications and messages**
- Inbox grouped by day, unread dot plus bold title, type icon, deep link to the target. Messages as a two-pane thread view (list | conversation); on mobile, list then conversation.

---

## 4. SPATIAL VISUALIZATIONS

### 4.1 Network Explorer / signal map (SVG, no tile servers)
- Stylized schematic of Dhaka: Metro Rail Line-6 drawn as a vertical line with station nodes (**verify station names and order against an official public source before use**), campus, mall, hospital, and public-place nodes placed by projected coordinates. Label **"Schematic, not to scale"**.
- Node shape by category; node size scales with real report count (clamped); a ping-ring animates on a node only when it has a report created within the last 24 demo-clock hours (real data).
- Click or Enter on a node opens a side panel: mode, partnership label, counts by type, last 3 reports, link to place page, "Explore in 3D" if zones exist. Optional arcs show real candidate matches between places; arcs are drawn only from stored match records.
- Pan and zoom (pinch on touch), keyboard-focusable nodes, and an equivalent list view toggle.

### 4.2 3D Venue Explorer (the signature experience)

**Scope:** one stylized, procedural metro-station scene. Label in UI: **"Illustrative model, not a survey of a real station."**

**Zones (stable IDs, stored in the database and returned by `GET /places/{id}/zones`):**
| id | Name | Level | Center (x, z) m | Size (w x d) m |
|---|---|---|---|---|
| `entrance-north` | North entrance | Street/Concourse (L0) | (-24, -10) | 8 x 6 |
| `entrance-south` | South entrance | L0 | (24, 10) | 8 x 6 |
| `ticketing` | Ticketing | L0 | (-12, 0) | 10 x 8 |
| `gates` | Fare gates | L0 | (0, 0) | 6 x 10 |
| `concourse` | Concourse | L0 | (10, 0) | 14 x 14 |
| `stairs-lifts` | Stairs and lifts | L0 to L1 | (18, -8) | 5 x 5 |
| `platform-1` | Platform 1 | Platform (L1) | (0, -4) | 40 x 5 |
| `platform-2` | Platform 2 | L1 | (0, 4) | 40 x 5 |

Level 0 sits at y = 0; level 1 (platforms) at y = -8 m. Coordinates are scene metres; the scene footprint is about 60 x 30 m.

**Geometry and look:**
- Procedural low-poly boxes and extrusions only. No imported models above 100 KB each; no textures above 512px; prefer flat color materials using the design tokens. Total triangles at most 40,000.
- Lighting: one hemisphere light and one directional light. **No real-time shadows.** Fake contact shading with darker floor decals.
- Colors come from tokens: scene background = `--bg`, structure = `--surface-raised`, floor = `--surface`, zone highlight = `--text-muted` at low opacity, markers by report type color. Scene reads correctly in both themes and updates on theme change without reload.

**Camera and controls:**
- Perspective camera, FOV 40, initial azimuth 35°, polar 55°, distance 55 m, target at scene center.
- Limits: polar 20° to 80°, distance 25 to 90 m, pan clamped to the footprint, damping on. Mouse orbit/zoom/pan, touch one-finger orbit, two-finger pinch and pan.
- Selecting a zone animates the camera to a framing of that zone in 600 ms (ease-in-out), and a "Reset view" button returns to the initial camera.
- **Level toggle:** a control separates levels vertically (platform level moves down by an additional 6 m over 500 ms) so occluded zones are reachable.

**Data binding (real data only):**
- Reports and sightings carry an optional `zone_id`. Markers render from `GET /places/{id}/zone-activity` (counts and items per zone). Reports without a zone appear under an "Unspecified area" group in the list view, not in the scene.
- Marker = cone or pin colored by type with the type icon in the HTML overlay label. When more than 6 markers overlap one zone, collapse into one badge showing the count; selecting it expands.
- Filters: type (lost, found, sighting), time range. Hover shows a tooltip; click or Enter opens the **real report** in a side panel, with a link to the full report page and a link back to the place page.
- Demo records are labeled demo in the panel.

**Accessible companion list (mandatory):** next to or under the canvas, a zone list with counts and report items. Selecting a zone or report in either updates the other. Fully keyboard-operable. The canvas has an accessible name and the page announces selection changes via an `aria-live` region.

**Performance and loading rules:**
- Load through dynamic import on the explorer route only. Three.js MUST NOT appear in the initial bundle (verify with a bundle report). Use tree-shaken imports (`three` modules and a small orbit-control implementation) and vendor locally.
- Budget: 3D chunk at most about **250 KB gzip**. If exceeded, reduce scope or justify in `docs/PERFORMANCE.md`.
- Render on demand: re-render only when the camera, selection, filter, theme, or animation changes. Cap device pixel ratio at 2 (1.5 on mobile). Disable antialiasing on low-power devices. Pause rendering when the tab is hidden. Dispose geometries, materials, and renderer on unmount. Handle WebGL context loss with a retry message.
- Target at least 45 fps with a 4x CPU throttle on a mobile viewport (390 x 844). If the target is missed after one optimization pass, simplify the scene (remove detail, reduce marker count, drop effects) before shipping.
- Load states: skeleton with progress text. Error state with a link to the 2D fallback.

**2D fallback (mandatory and polished):** SVG schematic of the same zones with the same markers, filters, selection, side panel, and list. Shown when WebGL is unavailable, the device is detected as low-power, the user chooses "2D view", or `prefers-reduced-motion` is set (the user can still opt into 3D).

**Reduced motion in 3D:** no automatic rotation; camera transitions become instant jumps.

---

## 5. MOTION SPECIFICATION

Tokens: durations `--d-fast` 120ms, `--d-base` 200ms, `--d-slow` 320ms, `--d-scene` 500 to 600ms. Easings: `--ease-out` cubic-bezier(0.16, 1, 0.3, 1); `--ease-inout` cubic-bezier(0.65, 0, 0.35, 1). Only `transform` and `opacity` are animated (plus `clip-path` for the reveal below). No layout-property animation.

| Interaction | Motion | Duration |
|---|---|---|
| Route change | Content fades and shifts 8px up; shared header persists (View Transitions API where supported) | 200ms |
| Omnibox open | Expands width and shows suggestion panel (fade + 4px rise) | 200ms |
| Filter / sort change | Tiles reflow with FLIP; entering tiles fade in; max 30 tiles animate | 320ms |
| Status chip change | Cross-fade with a 1-time pulse ring on the chip | 320ms |
| Notification arrival | Inbox badge counts up; new row slides in from top | 200ms |
| Match rank reveal | Candidates reveal in actual evaluation order, 80ms stagger; signal bars fill to stored values | 500ms total per candidate |
| Signal spine row hover | Highlights the corresponding region on both images | 120ms |
| Timeline event | New entry slides in at the top, previous entries shift down | 200ms |
| Upload | Thumbnail fades in; real progress bar only while uploading | 200ms |
| Form step change | Horizontal slide of 24px with fade | 200ms |
| Success (claim sent, handover done) | Check draws once (stroke animation), ping ring plays once | 500ms |
| Ping ring (map, markers) | Scale 1 to 2.2, opacity 0.6 to 0, 2 loops on first view, then only on new real events | 1200ms |

Rules:
1. Never block interaction during an animation; every animation is interruptible.
2. `prefers-reduced-motion`: replace movement with opacity changes of at most 120ms; ping rings become static rings; 3D transitions become instant.
3. No more than 3 simultaneous animated regions on screen.
4. Never animate fake events. Every animated status, count, or arrival corresponds to a real record.
5. One animation library at most, chosen only if CSS, View Transitions, and the Web Animations API cannot do the job. Record the choice and size in `docs/DECISIONS.md`.

---

## 6. PERFORMANCE AND ACCESSIBILITY BUDGETS (checked, not aspirational)

- Homepage on a throttled mid-range mobile profile (4x CPU, fast 3G equivalent): largest contentful paint at most 2.5s; cumulative layout shift at most 0.05; initial JavaScript at most 170 KB gzip excluding the lazy 3D chunk. If the existing baseline is already worse, the target is "no worse than baseline, and better where possible"; record both.
- Images: responsive sizes, lazy-loaded below the fold, explicit width and height, modern format where the stack supports it, EXIF stripped.
- Keyboard: every interactive element reachable and operable; visible focus ring using `--focus` (2px, 2px offset); skip link present.
- Semantics: landmarks, labeled controls, `aria-live` for toasts and timeline arrivals, alt text for item images (from the title when no description).
- Automated accessibility check (for example axe) runs on all main screens with zero serious or critical violations.

---

## 7. VERIFICATION PROTOCOL (required before declaring any screen done)

For each screen in section 3, 4.1, and 4.2:
1. Screenshot at **360, 768, 1280**, in **light and dark**; save to `docs/screenshots/after/<screen>-<width>-<theme>.png`.
2. Confirm: no horizontal overflow, no clipped text, correct contrast, token-only styling, correct empty/loading/error states.
3. Exercise every control on the screen; confirm backend effect where relevant.
4. Score with the 1 to 5 rubric from `RECOVERY_AGENT_PROMPT.md` (hierarchy, composition, typography, spacing, imagery, color, consistency, motion, mobile, states, "distinct from a template"). Fix anything below 4, then re-screenshot.
5. Log the pass in `docs/VISUAL_QA.md`. **Minimum two passes** for: homepage, feed, item detail, report flow, match view, simulation console, organization workspace, Network Explorer, 3D explorer.
6. Run automated checks: token lint, contrast, axe, bundle report, 3D frame-rate measurement, offline run (outbound internet blocked).

A screen is **not done** until steps 1 to 6 are logged. A screen that still looks like a generic template is not done regardless of passing checks.

---

## 8. EXECUTION ORDER FOR THIS SPEC

1. Tokens, fonts (including Bengali), icon set, theme switching without flash, base components (button, input, chip, tile, panel, tabs, toast, skeleton).
2. Homepage, feed, item detail, report flow (the Hero path first).
3. Match Intelligence and simulation console.
4. Place pages, directory, Network Explorer.
5. Organization workspace, notifications, messages.
6. Zone data model and APIs, then the 3D explorer and its 2D fallback (time-box about 6 hours; apply the kill criterion if frame rate cannot be met).
7. Motion pass across all screens, then verification protocol, then fixes.

Do not start step 6 until the Hero path passes `make demo-check` and steps 1 to 3 are complete. Keep the application runnable at every commit.
