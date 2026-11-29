# Verification record

Date: November 29, 2026. Windows, Node 24; branch `development`. Tests use disposable databases and loopback ports. Development records and the baseline backup were preserved.

## Confirmed results

| Check | Result |
|---|---|
| Sequential integrated regression | **225 tests passed** |
| Dedicated venue API/migration tests | **5/5 passed** |
| Dedicated recovery/security scenario gate | **13/13 passed** |
| TypeScript | Passed |
| Dependency audit | `npm audit --audit-level=high`: zero vulnerabilities |
| Production build and restart/handover lifecycle | Passed |
| Firefox end-to-end network verification | All five scenarios and manual photo/report/claim/proof/message/approval/token handover passed |
| Chromium responsive matrix | **72 main captures +6 SVG fallback captures**, 360/768/1280px, both themes, no horizontal overflow |
| Rendered accessibility |24 main-view axe checks, a separate 3D controls check and4 staff/thread checks: zero serious/critical violations |
| Static design checks |0 raw component CSS colors;58/58 contrast pairs; eager/lazy asset budgets and local dependency graph passed |
| Mobile measured budgets | **2,152 ms LCP,0.00196 CLS,95.07 active FPS** at 4× CPU; all asserted thresholds passed |
| Browser Use | Independent CDP screenshot and accessibility-tree inspection passed; [result](browser-use-verification.json) |
| Outbound-blocked operation | No outbound browser requests or unhandled page errors; lexical server also rejects external fetch |

Core tests cover deterministic replay/reset, stale sessions, live/campus isolation, production demo rejection, safe evidence/audit/inbox projection, private verification limits/cooldowns/quotas, organization boundaries, concurrent approvals, token expiry/reuse and illegal transitions. Venue tests cover exact geometry, existing-row preservation, idempotent migration, real counts/filters, unspecified areas, API/database place validation, privacy and independent sightings.

The final Firefox run repeated every scenario and the manual handover path after the UI integration. It retained30network screenshots at the same three widths and both themes.

## Chromium execution and provenance

The expanded Chromium verification completed in stages: the responsive/accessibility matrix, application-control continuation, then venue/error/motion/performance continuation. Only unfinished checks were resumed after fixes. Application assertions confirmed staff custody storage and queue keys; omnibox; map zoom/pan/reset; native dialog closing; public draft place/zone/step restoration; Bengali report/photo publication; private-answer exclusion; comparison zoom; feed/place filters; exact match notification and persisted thread messages.

The venue continuation confirmed selection parity between list/SVG/3D, real type filtering and report navigation, fresh deep links, shared API error/retry, initial venue failure/retry, WebGL context-loss fallback, reduced motion, native route keyframes, stopped idle rendering and measured budgets. The final targeted recaptures checked mobile marker separation and the staff/message states. See [control-verification.json](control-verification.json) and [browser-metrics.json](browser-metrics.json).

Harness issues corrected during the expanded checks were quoted numeric CSS selectors, waiting for actual asynchronous list/dialog results, and forcing a fresh navigation when testing startup hash handling. Application fixes included preserving the initial hash, restoring public drafts correctly and disabling both place/zone selectors while zones load. The final expanded checks were completed through continuations, rather than claiming a new uninterrupted whole-suite run. The default command below contains all stages.

Browser Use's first added screenshot call used incorrect positional CDP parameters. It was corrected to keyword parameters and the independent visual-only continuation passed; its screenshot is retained. Earlier successful Browser Use page/AX inspections were not substituted for that visual result.

The early parallel baseline passed 219/220: one subprocess exceeded a 45-second startup timeout. The dedicated13/13 gate and subsequent sequential 225-test regression passed. Restricted Windows attempts that failed in the loader's `os.userInfo()` call were not counted as application passes.

## Reproduce

```text
npm test -- --test-concurrency=1
npm run test:zones
npm run demo:check
npm run typecheck
npm run build
npm run test:production
npm run test:browser
npm run test:beacon
```

`npm run test:browser` owns its disposable server, browser and shutdown; never launch `tests/serve-browser.ts` manually. Never use `data/campusfind.db` for a test. Parallel runs require distinct temporary roots, ports and disposable database URLs. The lexical browser server blocks outbound internet. Optional ONNX tests (`test:local`, `test:browser:local`) may download a model on first use and are separate from the offline lexical demo.

For a failed-stage continuation, `CAMPUSFIND_CONTROLS_ONLY=true`, `CAMPUSFIND_VENUE_ONLY=true`, `CAMPUSFIND_FINAL_ONLY=true`, `CAMPUSFIND_PERF_ONLY=true` and `CAMPUSFIND_BROWSER_USE_ONLY=true` select the documented focused branches of the same foreground runner. Clear these variables for a full run. Continuations retain matrix evidence rather than overwriting it with an empty screen list. A complete matrix must exist before using a continuation.

## Evidence and limits

- 42 before frames: [screenshots/before](screenshots/before).95 after frames, including failures/selection/BrowserUse: [screenshots/after](screenshots/after). Main names encode actual width and visible theme. Earlier Firefox files use `network-*`.
- [VISUAL_QA.md](VISUAL_QA.md): three review passes and final rubric. [PERFORMANCE.md](PERFORMANCE.md): exact asset sizes, profile, samples and mobile simplification.
- [MATCHING.md](MATCHING.md): small synthetic matching evaluation; no field accuracy, semantic-image inference accuracy or hosted cold-start claim.
- Native/shared state patterns and representative forced failures were checked; no claim is made to have manually enumerated every possible transport/media failure or every screen-reader/browser combination.

Fixtures disclose simulation. Private answers and issued tokens are excluded from public artifacts. The existing campus client keeps its original contracts and design; its broader redesign/migration remains explicitly separate.
