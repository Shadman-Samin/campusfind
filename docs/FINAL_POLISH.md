# Sitewide polish — 11 December 2026

Implemented all ten items from the final polish review. Changes are local and uncommitted.

| Area | Result |
| --- | --- |
| Browsing | Returning from a report restores search, every filter, loaded results, and scroll. Applied filters can be removed individually or cleared together. |
| Saved searches | Colour and Since survive saving/restoring and also constrain saved-search alerts. Existing searches retain their identity. |
| Mobile recovery | My Recovery is reachable from the account menu and a prominent shortcut on Me. |
| Recovery | Cases lead with the current status or next step. Native expandable progress keeps the full timeline available below claim actions. |
| Claims | A match selects its corresponding lost report. Creating a required lost report returns to the original found item and resumes the claim once. |
| Detail and matches | Item details have one title and earlier actions. Mobile matches use compact previews and expandable public descriptions; matching evidence remains visible. |
| Copy | Utility pages have direct headings. How it works includes practical meeting and expired-code help. |
| Feedback | Requests display busy labels, prevent repeated submissions, and restore controls on failure. Watching survives refresh and can be toggled off. Dismissed matches offer Undo. |
| Navigation | Report creation and the active destination have distinct styles. Nested pages retain their parent destination. |
| Bangla | Fixed system notifications, password labels, and feed/photo/countdown numbers are localized. User-authored text remains intact. Unavailable Translate controls are removed. |
| Visual consistency | Decorative selection-like circles are removed, place names wrap, mobile search uses 16px text, and ordinary phones keep one report column. |

Integration review also fixed stale feed responses, a late match refresh after navigation, and modal opener focus while loading. Proof and pickup codes are never added to browser persistence; verification screenshots mask private fields.

The baseline suite exposed two production showcase failures. Startup now provisions missing showcase accounts without inserting sample reports into an existing production database, matching the documented contract and preserving existing reports and reserved accounts.

## Verification

- `npm test`: **267 passed**.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- `npm run build:vercel`: passed.
- `npm run check:design`: passed; all 58 token contrast pairs passed.
- `npm run test:production`: passed, including restart and completed handover.
- `npm run test:local`: **37 passed**, including real normalized 384-dimensional ONNX inference and Sharp sanitization in one process.
- Focused homepage browser run: **both engines passed**, 34 captures, 32 real axe scans at 320/360/768/1280px, English/Bangla, light/dark, motion and reduced motion. [Metrics](completion-home-metrics.json).
- Focused polish browser run: **both engines passed**, 40 captures and 40 real axe scans; filters, scroll, claim continuation, Undo, watching, modal focus and recovery expansion. [Metrics](completion-polish-metrics.json).
- Focused public-map browser runs: **both engines passed**, 24 venue/viewport checks each with lexical and local ONNX providers. All six venues, desktop/mobile, exact/approximate locations, nearby boundaries and privacy exclusions. [Lexical metrics](completion-map-metrics.json), [ONNX metrics](completion-semantic-map-metrics.json).
- Local browser startup explicitly verified **120/120 stored embeddings**, each finite, nonzero and 384-dimensional; provider status was `ready`.
- Local ONNX recovery stages completed in **Chromium and Firefox**: five report-to-return handovers and 13 report/photo/edit/recovery workflow groups, plus all five persisted compatibility scenarios. [Stage metrics](completion-flow-metrics.json). That command's final assertion failed on five Firefox software-WebGL warnings from the old gate that forced 3D; it is retained as partial command evidence, not an exit-zero run. There were no uncaught application errors after the missing-marker fix.
- The affected gate was corrected to exercise the current default 2D explorer; it also waits for fonts before intentional navigation. Its isolated ONNX retry **exited zero in both engines**, covering guest access, presenter/account switching, production-session exclusion, reduced motion, legacy routes, zone-prefilled reporting and modal focus. [Gate retry metrics](completion-gates-metrics.json). Unchanged successful recovery stages were retained rather than replayed again.

The new browser checks run through the existing disposable runner. They cover restored searches and scroll, Colour/Since persistence, selected claim pairs, new-report claim continuation, Undo, busy controls, watching, modal focus, recovery expansion, and English/Bangla themes. `CAMPUSFIND_BROWSER_FOCUS=polish` selects these checks alone.

## Completion follow-up

The interrupted work is integrated. The default browser suite includes homepage, public-map and polish checks. `CAMPUSFIND_BROWSER_FOCUS=flow` selects auth, report/media/edit, recovery, guest/presenter gates and scenario persistence without repeating the optional 3D matrices. Metrics now identify the selected focus and provider; focused runs are not a complete scene matrix.

One recovery run found a real missing Leaflet asset during report editing. The pinned Leaflet 1.9.4 distribution now includes both `marker-shadow.png` and `marker-icon-2x.png`; its existing standard marker was byte-compared with the same release before adding them. Homepage tests wait for decoded responsive images before navigation. Any browser cancellation is classified only for the mobile logo after the identical image has subsequently loaded and decoded; genuine missing assets still fail. Polish metrics retain actual scanner findings.

Updated showcase, architecture, implementation-boundary and demo instructions reflect the 120-report dataset, English/Bangla UI, default 2D maps, optional 3D, external OSM tiles, production showcase boundaries and opt-in local ONNX mode.

The exhaustive default 3D/browser matrix was deliberately stopped after three desktop scene navigation cases under slow software rendering; it is **not** recorded as a completed whole-suite pass. The focused checks above cover this continuation. Historical 3D, performance, manual six-minute rehearsal and hosted-delivery evidence retains its original scope; no new claim is made for those checks.

No commit or deployment was performed. Changes and generated evidence remain local. The acceptance demo uses a fresh disposable database and the local ONNX provider at `http://localhost:3001/`. Startup was checked for 120 stored, finite, nonzero 384-dimensional embeddings, `local-onnx`/`ready` health and both missing marker assets served successfully. The demo process is intentionally left running for local review; the normal campus database is untouched.
