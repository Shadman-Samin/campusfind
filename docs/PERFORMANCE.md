# Performance and design verification

Measured on November 29, 2026, on the local Windows/Chromium verification host. This is a reproducible development profile, not a claim about a physical phone or hosted cold starts. Machine-readable results are in [design-metrics.json](design-metrics.json) and [browser-metrics.json](browser-metrics.json).

## Method and budgets

`npm run build` bundles the local scene and runs `npm run check:design`. The checker uses UTF-8 bytes and gzip level 9. It follows the initial HTML scripts and static imports, rejects eager Three.js/explorer imports and unresolved/external runtime dependencies, inventories local fonts/styles, checks token colors and tests WCAG sRGB contrast. Browser measurements run separately through `npm run test:browser -- --beacon`; the runner owns and removes its loopback server and disposable database.

The homepage profile is a fresh browser context, cold cache, 390 × 844 viewport, 4× CPU throttle, 150 ms network latency, 200,000 bytes/second download and 100,000 bytes/second upload (fast-3G-equivalent). PerformanceObservers record LCP and layout shifts without recent input. The scene uses headless Chromium/SwiftShader, a fresh mobile-mounted renderer, 4× CPU throttle and warmed camera selections; active intervals are measured, not idle time. The script asserts LCP ≤2,500 ms, CLS ≤0.05 and scene FPS ≥45. These timing assertions can expose a slower verification host and must not be silently disabled.

## Before and after

The preserved pre-recovery source at `43d88b9` had 34,100 bytes / 10,154 gzip bytes of JavaScript and 10,539 bytes / 3,098 gzip bytes of CSS. No historical throttled browser timing is invented for that commit. Forty-two fresh baseline screenshots are retained separately.

The first integrated Beacon profiling run measured LCP 4,208 ms, CLS 0.867 and mobile scene 31.98 FPS / 131 draw calls. It was not accepted. Static scene batching reduced calls to 26, but the resized desktop renderer still measured 32.40 FPS on the mobile sample. The mobile tier was then simplified and tested with a renderer created at the actual mobile viewport.

A completed focused repeat measured **2,176 ms LCP**, **0.00196 CLS**, and **95.16 active FPS** across 59 frame samples, **23 draw calls / 1,116 triangles**. The final continuation measured **2,152ms LCP**, **0.00196 CLS**, and **95.07 active FPS** across58 samples with the same1,116 triangles / 23 calls. These readings are preserved in browser-metrics.json and asserted by the runner; small timing differences are expected.

| Asset/check | Measured integrated result | Budget |
|---|---:|---:|
| Initial JavaScript, all eager scripts | 21,487 gzip bytes | 174,080 bytes (170 KiB) |
| Lazy explorer controller | 5,792 gzip bytes | Separate from eager graph |
| Three.js + scene, gzip level 9 | 146,252 bytes | 256,000 bytes (250 KiB) |
| Three.js + scene, ordinary gzip build report | 146,800 bytes | Same budget |
| Tokens + network CSS | 10,132 gzip bytes | Reported separately |
| Local fonts | 246,132 bytes total | Reported separately |
| Component CSS raw hexadecimal colors | 0 | 0 |
| Text/semantic/focus/control contrast pairs | 58/58 pass | WCAG 4.5:1 text / 3:1 controls |
| Geometry | Desktop ≈1,848; mobile ≈1,116 triangles | ≤40,000 |

Run the checker for exact byte totals after edits. Different gzip levels explain the two scene numbers; neither is an estimated dependency size. Font and CSS costs are not hidden in the JavaScript totals.

## Changes that earned the result

- Discovery paints its stable layout before session and timeline requests. The initial main area reserves space, and a constant-height local/demo status strip prevents a 44px session-loading jump. Requests never invent report data.
- Static scene boxes are merged by material and level; zone hit surfaces, selection and moving platforms remain distinct. There are no textures, imported models, shadows or postprocessing.
- Mobile removes secondary furniture, ticket slots/gate arms, train windows and small platform signs. It preserves all eight zones, structural circulation, report markers and the full accessible list. Antialiasing is off and DPR is capped at 0.85 for this tier; desktop caps at 2. HTML labels stay sharp. Unselected mobile zone labels are omitted to prevent collision and projection work.
- Label projection caches stage dimensions and avoids redundant ARIA/style writes. Camera dragging skips hover raycasts.
- Rendering is on demand, pauses while hidden, and disposes controls, listeners, geometries, materials and renderer on route exit. The automated run asserts that idle draw counts stop increasing.
- The SVG/list renderer uses the same API results, filters and selection. Reduced-motion and weak-device defaults select it; WebGL failure/context loss retains access to real reports and retry.

All demo fonts, photographs, icons and 3D code are local. Browser routes block outbound requests; the lexical test server also rejects outbound fetch. Full recovery and a production restart/handover are tested independently of the graphics layer. Semantic image inference, hosted/network deployment performance and physical-device battery/thermal behavior remain unmeasured.
