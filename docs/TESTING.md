# Verification record

Date: 2026-11-29. Host: Windows, Node 24.16.0. Work remains on `development`.

## Recorded passes

- Baseline: **207 tests passed** before feature integration, plus existing Firefox workflows at 1440px and 390px.
- Integrated regression: **218 tests passed**, no skipped tests, including the first eleven network API checks. The later final scenario checks cover additional input-validation, completion-notice and rate-limit changes.
- `npm run typecheck` passed after the final source changes.
- `npm run build` passed; `npm run test:production` verified the bundled production artifact, restart with persistent keys and completion of an approved handover. Final post-review build/production check is recorded below when complete.
- The first network browser run passed all five API-backed scenario journeys, keyboard controls and screenshots at **360, 768 and 1280px, light and dark**, with all non-local browser requests blocked.
- The combined browser regression caught a mobile layout regression from an extra campus banner. It was corrected by moving the network link into the existing header; the failed layout assertion was retained.

## Reproduce

```text
npm test -- --test-concurrency=1
npm run demo:check
npm run typecheck
npm run build
npm run test:production
npm run test:browser
npm run eval:network
```

The browser command owns one disposable loopback server and its shutdown. Do not launch `tests/serve-browser.ts` directly. Its lexical run blocks non-loopback backend fetches as well as non-local browser requests. Real API requests, Sharp processing and local database operations remain enabled. Tests never target `data/campusfind.db`; each runner owns a disposable database. For concurrent runs use distinct `CAMPUSFIND_TEST_TMP` directories and free test ports. The final runs used `data/qa-network` and `data/qa-firefox` as separate temporary parents.

Sandbox note: Node's tsx loader failed in `os.userInfo()` with `uv_os_get_passwd`/ENOMEM under the restricted Windows profile. The checks ran successfully using the permitted unrestricted execution path. This was not reported as an application-test failure. No dependency was installed to work around it.

Coverage includes deterministic replay and scope reset, untouched live/campus rows, generation-invalidated sessions, demo-off credential rejection, production startup guards, safe evidence/audit/inbox projection, verification cooldown/lockout/quotas, organization boundaries, claimant separation, concurrent approvals, token expiry/reuse and exhaustive illegal-transition graphs. Browser coverage includes real manual forms for reports/photos, claims, private verification, messages, human approval and token handover in addition to scenario controls.

## Performance and evaluation limits

- Original local homepage assets at baseline commit `2e770d4`: **141,532 bytes** (HTML, JavaScript and CSS, uncompressed; excludes API bodies, photos and external font downloads).
- New network homepage assets: **48,059 bytes** (HTML, JavaScript and CSS, uncompressed; excludes API bodies and photos). About 66% smaller for these local assets. The old campus interface remains available and is not replaced by this comparison.
- First network browser-interactive measurement in the initial Firefox run: **3,812 ms**, including network-context initialization and demo session setup. No historical before-TTI measurement was captured; do not claim a measured TTI speedup. Explorer rendering uses already-loaded place data and no map tile service.
- No deployment target was supplied, so hosted cold starts/TTI are unmeasured. The development demo needs no ONNX download or model preloading. A semantic image model is not installed or claimed.
- Synthetic matching metrics and failure cases are in `MATCHING.md` and `network-matching-results.json`. No real-campus or image-model accuracy is claimed.

Screenshots are saved under `docs/screenshots/network-<view>-<width>-<theme>.png` for discover, Explorer, match evidence, recovery operations and inbox. Images are simulated report fixtures; no submitted private answers or issued tokens are placed into public assets or screenshot artifacts.

## Final checks

- Final `npm run demo:check`: **13/13 passed**, zero failures/skips, including input validation, completion-notice, quota audit and image-ablation checks.
- Final production rebuild and production restart/handover verification passed with a disposable temporary parent outside public/data. An earlier setup guard rejected a temporary parent inside data; no application data was touched.
- Final combined `npm run test:browser` passed: existing campus desktop/mobile workflows, all five network scenarios, manual report/photo/claim/verification/message/approval/token forms, persona separation and keyboard controls.
- All 30 screenshots refreshed across 360/768/1280px and light/dark. No horizontal overflow or unhandled browser errors; no external browser requests. Non-loopback backend fetches were blocked in this lexical verification.
- Latest local first-interactive sample: **3,654 ms**. No historical TTI speedup is claimed.
- Development handoff: `npm run demo` launches the fresh namespace at port 3001 by default; open `/network.html` for acceptance testing. Existing campus/development data is preserved.
