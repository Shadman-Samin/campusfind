# Venue explorer implementation

The implemented explorer covers Farmgate Metro Station. Eight stable database zones drive a local procedural scene labeled **Illustrative model, not a survey of a real station.** Real lost/found/sighting records create markers. Unzoned records appear only in the unspecified-area list. No official layout or partnership is asserted.

## Files and data

- `src/network/zones.ts`: additive idempotent migration, exact geometry and API/database place-membership validation; existing rows are preserved.
- `src/network/routes.ts`: scoped public `/api/network/places/:id/zones` and `/zone-activity` APIs, filters/counts/demo labels. Only Farmgate has zones.
- `public/explorer.js`: lazy route controller, filters, synchronized accessible list, report panel and SVG.
- `public/explorer-scene.js`: procedural Three.js/OrbitControls source; `public/vendor/scene.js` is the minified local bundle.
- `public/explorer.css`: route-loaded token styles.
- `scripts/build-explorer.mjs`: reproducible bundle/gzip report. Rebuild with `npm run build:explorer`; verify graph/byte budgets with `npm run check:design`.

Reports/sightings accept validated optional zone IDs. Hero fixtures use concourse/gates through ordinary endpoints. Activity includes grouped public items, counts, clock and unspecified area. No answer hash, private proof, inline private media or token is exposed. Historical sighting timestamps remain zero/unknown rather than fabricated; positive time filters exclude them.

## Rendering and interactions

Low-poly geometry, local flat materials, simple lighting and no real-time shadows keep the scene bounded. OrbitControls supplies mouse/touch orbit, zoom and pan. Zone selection frames a zone; reset restores the overview; separation moves platforms below concourse. Themes update the palette. Scene/SVG/list selection updates the shared public report panel and live announcement; full report uses the real application callback.

Rendering responds to camera/state/animation changes and stops when settled. Pixel ratio is capped; hidden tabs pause rendering. Disposal releases geometry, materials, controls, observers and WebGL resources. Context failure returns an explicit fallback/retry message. Generation guards prevent stale imports replacing newer views.

SVG/list share records, filters, selection and report actions. Reduced motion or low resources selects 2D initially; users may opt into 3D. Reduced motion removes camera travel. Recovery/search/authentication remain independent of WebGL.

## Verification checkpoint

Dedicated venue checks passed **5/5**; full sequential regression passed **225 tests**. Chromium captured main views and venue fallback at three widths/two themes, including selection evidence; no page errors or outbound browser dependencies were observed in that pass. The final venue/error/motion continuation passed. Rendered accessibility checks have zero serious/critical violations; the fresh mobile-mounted4× CPU sample measured95.07 active FPS,23 draw calls and1,116 triangles. The simplified mobile tier disables antialiasing and caps DPR at 0.85, retaining all eight zones and real activity.

See [TESTING.md](TESTING.md), [VISUAL_QA.md](VISUAL_QA.md), [PERFORMANCE.md](PERFORMANCE.md) and the generated metrics. The built local scene is within its static 250-KiB gzip budget at this checkpoint; regenerated metrics own exact final bytes.
