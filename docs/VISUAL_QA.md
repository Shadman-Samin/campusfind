# Beacon visual QA

Review date: 2026-11-29. This log records observed frames, concrete defects and refinements. A screenshot demonstrates a rendered state; it does not establish an API effect, motion quality, a screen-reader result or a forced error path. Those checks use the integration runner and its saved evidence.

## Evidence and scope

- Baseline: [screenshots/before](screenshots/before), 42 fresh Chromium frames covering seven existing views at 360, 768 and 1280px in both themes. These are preserved baseline frames, not renamed after frames.
- Redesigned views: [screenshots/after](screenshots/after). Main filenames are `<view>-<width>-<theme>.png`; the same-data fallback uses `explorer-2d-*`. The integration runner checks twelve main views, three widths and both themes, then captures the organization and message workflows separately.
- Browser checks: [browser-metrics.json](browser-metrics.json) and [tests/recovery-browser.cjs](../tests/recovery-browser.cjs). The matrix checkpoint inspected during this review contains 72 main-screen entries and 24 axe results (twelve views in each theme), with zero serious/critical violations, zero recorded external requests and zero unhandled page errors at that checkpoint. A matrix checkpoint alone is not the final interaction-run result.
- Tokens: [design-metrics.json](design-metrics.json) and [scripts/check-design.mjs](../scripts/check-design.mjs). The integrated checker passes zero raw CSS colors and 58/58 contrast pairs. It measures local assets and separates the lazy scene from initial JavaScript.

## Pass 1 — first rendered implementation

Inspected the first 360px light-theme frames for home, feed, detail, report form, match intelligence, simulation, recovery desk, inbox and place detail. Also inspected the initial 1280px homepage, match comparison and procedural venue view, including a dark match frame.

| Experience | Concrete weakness found | Refinement applied |
|---|---|---|
| Homepage | The previous screen was a marketing headline above repeated cards; it did not expose item search and spatial context together. | Replaced it with the required search-first seven/five composition, grouped place/item suggestions, a live SVG signal map, image strip and four real recovery states. The mobile frame shows legible Bengali text. |
| Feed | The full filter form occupied roughly 470px on a 360px screen before any item imagery. | Added a mobile Filters & sort button and a native bottom-sheet dialog; the form returns to its original location when closed. |
| Item detail | The old feed had no dedicated public object inspection composition. | Added the image/facts split, a native image-inspection dialog, place context and the actual report timeline. Public-only facts remain explicit. |
| Report flow | The previous single form mixed public data, photo input and private proof. | Four native fieldsets and a visible stepper now separate What, Where/when, Photos and Private details. The public preview excludes private answers and draft storage excludes answers/photo data. |
| Match intelligence | Native progress bars appeared browser-green rather than the design's semantic match color. | Added explicit Firefox and WebKit progress pseudo-element styling using `--match` and `--border`. Synchronized imagery, stored raw/normalized/weight/contribution values and comparison labels are visible. |
| Simulation | A long current-beat heading took five lines on mobile; a stretched desktop live panel left an unnecessary empty area. | Reduced only the mobile live-panel title to the existing 22/28 token and aligned the live panel to the top. Script, application data and real events remain distinct. |
| Recovery desk | Public-card density obscured the role-specific queue and decision surface. | Added the report/claim queue, detail and custody/audit composition. The mobile stack preserves action order. |
| Inbox | A pseudo unread dot became an extra CSS grid child. The bell jumped to the opposite side; title/time collided; Open update broke into four lines. | Removed the extra pseudo child, aligned icon and text explicitly, put the timestamp on its own line and gave the two mobile actions equal usable widths. The title's unread indicator remains. |
| Place page | The earlier page did not distinguish venue information from report browsing. | Added a place-information surface, mode/partnership labels, Lost/Found/Sightings/Matches tabs and a 3D link only where zones exist. |
| Global demo marker | A floating pill covered map labels, public-description lines and presenter controls in full-page captures. | Replaced it with one full-width status band at the start of the document, sticky at the viewport top and occupying 44px of normal flow. Removed the floating bottom positioning. |
| Venue | On 360px, all zone buttons collided over the small model and obscured the geometry. The default information panel said LEVEL UNDEFINED for an unspecified area. | Mobile 3D now shows the selected zone label and real report markers; every zone remains selectable in the companion list. The unspecified-area panel omits nonexistent level/type values. |

## Pass 2 — responsive and theme review

Inspected the regenerated 360px light/dark frames and representative 768/1280px frames for each composition. The second-pass mobile inbox showed a stable icon/title/date block and two readable action buttons. Match signals use the dedicated violet hue in After Hours. The feed's first image appeared immediately after the compact control row. Detail and report-form labels remained readable, and the public/private boundary was visible.

Additional concrete findings and fixes:

1. At 768px, a three-column filter grid placed flat label/control siblings into unrelated columns. The 701–800px layout now uses explicit label/control pairs. Below 700px the same form remains in the bottom sheet.
2. The presenter's two selects were clipped inside its tablet-width left pane. They now stack between 701 and 1100px; desktop keeps the wider pair.
3. A narrow recovery queue broke `open` across multiple lines. Tablet queue rows may wrap the status as a unit and the pill can use the row width.
4. The network's long MRT caption clipped at 360px. It was shortened to `MRT 6 · STOPS OMITTED`; the nearby explanation still says that this is an excerpt and names the source.
5. In the SVG venue fallback, Fare gates and Concourse labels touched on mobile. The diagram uses the shorter Hall label while the accessible list retains the complete Concourse name.
6. A selected-venue screenshot named dark was actually light because the test had changed theme state inconsistently. The capture runner now sets the theme and updates the button label together. Screenshots are evidence of the visible theme, not of their filename alone.
7. Full-page screenshots retained a previous scroll offset. A sticky status band was consequently painted in the middle of the stitched image despite its reserved flow space at the top. The screenshot hook now scrolls to `(0, 0)` and waits for a paint before capture.

Reviewed desktop details included readable public facts, image presentation, the match evidence spine, the three simulation zones, the real event stream and the selected fare-gates/list synchronization. No new horizontal clipping was observed in those inspected frames. The runner additionally asserts document width at every captured width/theme/view.

## Pass 3 — final refinement check

The final narrow source changes are in `public/network.css`, `public/network.html` and `public/explorer.css`; no data, API or workflow logic was changed by those styling refinements. CSS parsing, single-marker uniqueness, token lint and the 58 contrast checks were rerun successfully after the changes.

The newly selected-venue desktop frame confirms that the top DEMO DATA band occupies its own space above the masthead, and that selecting fare gates frames the correct zone and mirrors the selection in the accessible directory.

The recaptured matrix has now been inspected for the top status band at scroll origin, 701–800px filter pairing, tablet presenter selects/queue pills, the shortened mobile network caption, hidden unselected mobile 3D labels and the Hall fallback label. Those static refinements are confirmed: the status band starts above the masthead without crossing content, label/control pairs align, selects expose the complete selected labels, queue statuses remain whole words, the network caption fits, and the fallback labels no longer touch. Fresh 360px protected-message and 1280px dark organization frames also show readable thread content and real custody/review actions.

One final mobile venue refinement separates the found and lost HTML marker labels vertically by existing 24px tokens; the two labels had still touched after other zone labels were removed. That offset is applied and parses successfully, with a fresh mobile marker frame still to be checked by the root continuation. Earlier frames remain useful pass evidence; they must not be mistaken for confirmation of a later change. The root integration run records the completed control assertions.

## Review rubric

Scale: 1 unacceptable, 2 weak, 3 a concrete issue remains, 4 meets the visual standard, 5 especially strong. Scores concern the inspected composition and rendered frames. Final4ratings include the completed recaptures and dynamic checks described below. Scores are editorial judgments, not inferred API or accessibility test results.

| Experience | Hierarchy | Composition | Type | Spacing | Images | Color / contrast | Consistency | Motion | Mobile | Empty / loading / error | Distinct product |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Homepage | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Item feed | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Item detail | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Guided report | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Match intelligence | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Simulation console | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Recovery / organization desk | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Network Explorer | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Place detail | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Inbox / messages | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| 3D venue | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Same-data 2D venue | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |
| Architecture view | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |

The image criterion covers treatment of public item photos or spatial imagery, not the existence of a photo in an inbox or queue. Missing photos remain honestly labeled. No imagery was invented to raise a score.

### Dynamic verification gate

The integration runner exercises the omnibox by keyboard; map zoom/pan/reset; item inspection; bottom-sheet closure; four-step reporting and draft restoration; private-answer exclusion from storage; upload and zone persistence; synchronized match zoom; type/place filters; real organization custody; queue keyboard movement; inbox deep links; protected messaging; 3D/2D selection continuity; real report navigation; reduced-motion default; idle rendering; external-request blocking; axe; and measured mobile performance. It uses the disposable runner-owned server and database.

Static empty states were observed for a quiet network, absent claims/custody and empty zones. The final runner forced the shared asynchronous error/retry pattern and the venue-specific initial-load/context-loss paths, and the root inspected their captured results. This covers the shared patterns; it is not a claim to have visually enumerated every possible transport/media error on every view.

Dynamic evidence now closes the earlier pending cells: native route keyframes use transform/opacity and 200 ms; the reduced-motion branch uses opacity-only effects at ≤120 ms and selects the 2D renderer. Real reporting, filters, messages and scenario updates remained operable. The mobile camera sample measured 95.07 active FPS; the scene stopped drawing when idle. The final homepage profile measured2,152 ms LCP and 0.00196 CLS. These are saved measurements, not scores derived from still images.

The matrix has24 main-view axe checks with zero serious/critical violations; a separate 3D controls check and four staff/thread checks also passed. Outbound browser requests and unhandled page errors were absent. Browser Use's independent visual/AX pass succeeded. All screenshots at 360/768/1280 in both themes are retained, with targeted recaptures for the last mobile/staff/thread refinements. See TESTING for the staged run provenance and PERFORMANCE for the exact host/profile and remaining real-device limits.
