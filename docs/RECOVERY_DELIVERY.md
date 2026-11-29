# Recovery delivery — November 29, 2026

Implemented on `development` from the preserved recovery baseline. The application remains runnable; no deployment or remote push was performed. Existing development records and campus contracts are preserved.

## Delivered

- Beacon design system with Warm Paper/Night Platform themes, local display/UI/data/Bengali fonts, SVG icons and distinct compositions for discovery, places, feed/detail, guided reporting, match evidence, simulation, operations and inbox/protected threads.
- Real search and spatial context, filtered image-first reports, public item inspection/timelines, four-step public/private reporting with safe draft restoration, stored evidence and synchronized image inspection, authorized custody/claim/handover actions and entity-specific notifications.
- Eight persistent Farmgate zones with additive migrations, optional report/sighting references and namespace-safe public zone-activity APIs. Historical unknowns remain unknown.
- One local procedural Three.js venue with real report markers, mouse/touch controls, zone framing, level separation, selection/filter parity, accessible companion list, public report links and equivalent SVG fallback. Rendering is lazy, on demand, theme-aware and disposable; reduced motion/low resources choose 2D.
- Responsive images/evidence, native dialogs, keyboard paths, retry states and actual graphics-loss recovery. Mobile secondary detail was cut after profiling, preserving all zones and recovery functions.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Baseline/data preserved; invariants pass | `2582571`, tag `recovery-baseline-20261129`, ignored local DB backup; [audit](RECOVERY_AUDIT.md), 225 regression tests |
| Hero/replay/variants; permissions/privacy | 13/13 recovery gate, all five Firefox journeys and manual token handover; [testing](TESTING.md) |
| Reports, verification, messages, notifications, organization workflow | Real APIs and authorized operations; [control record](control-verification.json), [scenarios](DEMO_SCRIPT.md) |
| Real matches and stored evidence | `src/network/matching.ts`, public evidence projection, privacy/concurrency tests; [matching limits](MATCHING.md) |
| Both themes and all major Beacon compositions | [design brief](DESIGN_BRIEF.md), 42 before / 95 after frames, [visual QA](VISUAL_QA.md) |
| Accessible motion and controls | Native transform/opacity keyframes; ≤120 ms opacity-only reduced branch; 29 rendered axe checks across main/3D/staff/thread states with zero serious/critical violations |
| Local 3D, real zones, list and fallback | [implementation](EXPLORER_IMPLEMENTATION.md), 5/5 zone tests, selection/filter/report/context-loss assertions |
| Repeated critique | Three logged visual passes, concrete repairs and final 4+ rubric; [VISUAL_QA](VISUAL_QA.md) |
| Performance/offline | 21,487 B eager JS gzip; 146,252 B scene gzip; 2,152 ms LCP/0.00196 CLS/95.07 FPS measured mobile profile; [performance](PERFORMANCE.md) |
| Browser Use visual evidence | [result](browser-use-verification.json), [captured live explorer](screenshots/after/browser-use-1280-dark.png) |
| Build/restart | Production build and persistent-key restart/handover test passed; final local asset pipeline and syntax checks passed |

The expanded Chromium checks were completed through matrix/control/venue continuations, with provenance in TESTING; an uninterrupted final rerun is not claimed. The standard full runner includes those same checks. Human visual review covered the captured compositions; this is not a physical-phone or exhaustive assistive-technology certification.

## Implemented, simulated and planned

Reports, matching, states, private checks, messages, inbox, custody, disputes, handover, events, zone APIs and rendering are implemented. Demo people, circumstances and organization partnerships are simulated and labeled; the operations they perform are real. The metro model is illustrative and not an official survey.

External email delivery, QR camera/encoding, semantic-image inference, comprehensive OCR redaction, advanced analytics and historical campus redesign/migration remain explicitly limited. No fake service, QR graphic, generated analytics or AI inference claim stands in for them. See [IMPLEMENTED_VS_SIMULATED](IMPLEMENTED_VS_SIMULATED.md).

## Run and present

After `npm ci`, run `npm run demo`, then open `http://localhost:3001/network.html`. The showcase owns a new temporary database. Follow [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for the six-minute Hero and venue/fallback walkthrough. Stop the showcase with Ctrl+C. The preserved campus interface is available at `/index.html`.
