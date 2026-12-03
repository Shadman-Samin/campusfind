# Venue explorer implementation

The explorer covers all six listed places. DIU exposes all 31 landmarks from `diuCampus.html` plus the campus grounds. DMC exposes all 24 landmarks from `dmcCampus.html` plus its three existing public service/pickup/walkway areas. Each metro station exposes eight areas covering all five source-map hotspots. Bashundhara exposes all five areas in its current model; no separate supplied mall map is present in this workspace.

Every area can be selected in the 3D scene, the directory or the dropdown and used to start a report. Selection and reporting still work in the accessible directory when graphics fail. Supplied campus buildings use their actual model surfaces as hit targets. Distinct residential buildings and Bonomaya 2 retain their own area IDs.

`public/scene-areas.json` records every supplied DIU and DMC landmark and connects its model ID to its report-area ID. Both the catalogue and the renderer use it. Existing report-area IDs and stored names remain compatible; map labels such as Green Garden, DSC Lake and YKSG appear in the explorer. Search accepts both old and displayed names. Model coordinates are illustrative and do not establish surveyed positions, interiors or partnerships.

## Files and data

- `src/network/zones.ts`: additive idempotent migration, exact geometry and API/database place-membership validation; existing rows are preserved.
- `src/network/routes.ts` and `src/routes/ui.ts`: place-scoped zone/activity APIs, filters, counts and full area-name report mapping, including names containing the middle-dot separator.
- `public/explorer.js`: lazy route controller, filters, synchronized accessible directory and report panel.
- `public/explorer-scene.js`: shared Three.js/OrbitControls interactions; `diu-campus.js`, `dmc-campus.js` and `metro-station.js` preserve the supplied models. `public/vendor/scene.js` is the minified local bundle.
- `public/explorer.css`: route-loaded token styles.
- `scripts/build-explorer.mjs`: reproducible bundle/gzip report. Rebuild with `npm run build:explorer`; verify graph/byte budgets with `npm run check:design`.

Reports/sightings accept validated optional zone IDs. Hero fixtures use concourse/gates through ordinary endpoints. Activity includes grouped public items, counts, clock and unspecified area. No answer hash, private proof, inline private media or token is exposed. Historical sighting timestamps remain zero/unknown rather than fabricated; positive time filters exclude them.

## Rendering and interactions

OrbitControls supplies mouse/touch orbit, zoom and pan with consistent speeds across every model. The camera target has no centre or height clamp; users can pan freely and inspect models from above, beside or underneath. Wheel input zooms smoothly toward the pointer, including over map labels, and never scrolls the page while inside the map. Two-finger gestures pan and zoom; arrow keys pan, plus/minus zoom and Home resets. The canvas preserves page scroll when receiving focus. Zoom buttons share the same camera behavior. Close-up inspection adjusts the campus near plane without sacrificing distant ground precision. Only primary unmodified taps select areas, so panning and multitouch cannot accidentally reframe the camera. Area selection frames the selected landmark and synchronizes the report panel, directory and dropdown. Reset restores the overview. Metro platform separation, daylight/dusk, responsive layouts and reduced motion remain available.

Rendering stops when settled; hidden tabs pause it. Disposal releases geometry, materials, controls, observers and WebGL resources. Graphics failure retains the complete area directory with an explicit retry action. Authentication and reporting remain independent of WebGL.

## Verification

`CAMPUSFIND_BROWSER_FOCUS=areas npm run test:browser` runs the runner-owned disposable server and verifies every area across all six places, mobile DIU/DMC layouts, actual mesh clicks on newly connected buildings, full-name report context and selection after graphics loss. `tests/recovery-zones.test.ts` checks the catalogue against the original supplied maps and additive migration. `tests/ui-api.test.ts` round-trips every area through persisted reports and their activity groups.

Build the local module with `npm run build:explorer`; `npm run build` also checks design and bundle budgets. Tests must use disposable databases and distinct temporary roots/ports; never use `data/campusfind.db`.
