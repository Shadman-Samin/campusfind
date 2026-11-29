# Recovery audit

Baseline: `development`, commit `43d88b9` (2026-11-29). This audit treats earlier delivery notes as claims and traces the implemented code and repeatable checks. The root agent preserves the branch, prompt files, baseline tag and database backup before integration.

## Core evidence

| Feature | Classification | Evidence and limitations |
|---|---|---|
| Report creation and public photos | Working | `src/network/routes.ts` `POST /reports` validates fields and occurrence time, sanitizes uploads with Sharp, hashes private answers, saves a report and event transactionally. `tests/network.test.ts` exercises real report endpoints in five scenarios; `tests/media.test.ts` covers image failures and metadata handling. |
| Match computation and stored evidence | Working | `POST /matches/compute` retrieves scoped open lost/found records and uses `src/network/matching.ts`. Signals, weights, contributions, reasons and fallback descriptions are stored in `network_candidates.evidence`; public inputs are projected explicitly. A public-photo fingerprint is implemented, semantic image inference is missing and visibly disclosed. |
| Claim and blind verification | Working | Separate claims, claims-to-report references and validated state transitions; hashed normalized answers, constant-size comparisons, finite account/claim/peer budgets, cooldowns and three-attempt manual-review lockout. Tests compare wrong-answer output and inspect events for leaked material. |
| Ownership and competing claims | Working | `network_one_winner` and `network_one_lost_winner` unique partial indexes constrain approvals. Completion rechecks open reports and approved undisputed claim inside a write transaction. Other claims are rejected with recorded reasons. Concurrent approvals are exercised in `tests/network.test.ts`. |
| Notification persistence | Working | `notice()` inserts scoped deduplicated inbox rows and immutable notification events; preference suppression is limited to optional types. Completion uses a distinct notification type. External delivery is not configured. |
| Email preview | UI-only or simulated | Inbox includes `Simulation: email preview` in demo space. No delivery claim is made. A durable network email outbox is missing. |
| Private messaging | Working | `POST /messages` authorizes claimant or appropriate reviewer and saves masked text plus events. `/activity` filters messages by authorized claim IDs. |
| Handover | Working | Separate authorized handovers; expiring one-use text tokens, wrong/reused/expired rejection, report return only on completion. QR rendering/scanning is missing. Ordinary authorized handover is the Hero path. |
| Organization workflow | Working | `/activity`, `/custody`, claim review and handover check explicit organization membership using `isStaff`/`reviewer`. Wrong-organization and community-persona attempts are rejected server-side. Analytics are not invented. |
| Sightings and following | Working | Sightings are independent records and never return a report. Visible sightings notify the owner and place followers. Removal/moderation transitions are separate. |
| Demo reset, replay, personas | Working | Config defaults demo off and rejects demo in production. Reset deletes only scenario space, increments generation, invalidates stale sessions, and reconstructs steps through ordinary endpoints. Five deterministic API scenarios are tested. |
| Network and public pages | Working but visual repair required | Existing `public/network.*` provides navigation, discovery, schematic, forms, matches, desk and inbox. Existing screenshots are evidence of the previous rendering only; the root visual audit captures fresh before/after evidence. Baseline typography, screen compositions and token rules did not implement the strict Beacon specification. |
| Zones and venue explorer | Missing at baseline | No zone table, report/sighting zone reference, zone endpoints or Three.js scene exists in `43d88b9`. This is the main new data integration required by the recovery brief. |
| Historical campus client | Working, separate client | Existing campus APIs and pages retain their contracts and tests. Recovery work preserves their records and privacy boundaries. |

## Invariants preserved

Report, candidate, sighting, claim, custody, handover and dispute state machines are independent in `src/network/store.ts`. Derived candidate/claim indicators are queried, never report states. Events are immutable by database trigger. AI computes suggestions only. Public report serialization strips answer hashes, image fingerprints and private media data. Scoped demo tokens cannot authorize campus APIs, mutate live state or cross scenarios. Organization mutations require matching membership. All fixtures, photos and scripts use local assets; no external service is required by deterministic demo matching.

## Baseline execution

The initial sandbox run failed before application code because Windows `tsx` called `os.userInfo()` and received `uv_os_get_passwd ENOMEM`. The same disposable test command was rerun through the unrestricted execution path; logs are retained under `.recovery-work/core/`. The baseline full regression completed **219/220 passing** in 517 seconds. The one failure is the existing demo-off subprocess startup check: its process exceeded the fixed 45-second timeout (`status=null`), with no assertion of a privacy/production violation. All Hero/variant determinism, privacy, blind verification, organization, concurrent approvals, token and state-machine checks passed. A separate network-only **`npm run demo:check` gate passed 13/13** in 317.75 seconds, including demo-off and production guard checks. The final integrated full suite must run without competing suites to confirm that transient startup timeout is absent.

## Prioritized repairs

1. Preserve the tested recovery engine and confirm Hero/full-suite gates before UI integration.
2. Add idempotent venue zones, optional report/sighting zone references and privacy-safe namespace-scoped activity APIs; reject cross-place zones at API and database boundaries.
3. Apply Beacon tokens, bundled fonts, distinct compositions and purposeful accessible motion to real workflows.
4. Bind one lazy local Three.js scene and an equivalent accessible SVG/list fallback to real zone activity.
5. Recheck every main screen, permission boundary, reset/replay and offline dependency path with reproducible browser evidence; document actual performance and remaining limitations.

## Additive backend repair delivered for integration

`src/network/zones.ts` persists the eight exact illustrative Farmgate zone IDs and dimensions. Startup adds nullable report/sighting zone references and a sighting timestamp without rebuilding or deleting existing tables. Composite place/zone membership is checked by API validation and database insert/update triggers. Existing records retain a null zone and appear in the unspecified-area group. Historical sightings have an unknown timestamp represented as zero; they are included with the unfiltered view but excluded by a positive `since` filter. No historical time is invented.

- `GET /api/network/places/:id/zones`: `{place_id,zones}` with stable zone geometry and level metadata. Other known places return an empty array; unknown places return 404.
- `GET /api/network/places/:id/zone-activity`: `{place_id,zones,unspecified,clock}`. Each group has `{counts:{lost,found,sighting},items}`. Optional `type=lost|found|sighting` and `since=<epoch milliseconds>` apply equally to counts and items. Items include a real `report_id`, public photo URL, timestamps and an explicit `demo` boolean.
- Place discovery exposes `has_zones`; report and sighting creation accept optional `zone_id`. Hero reports bind to `concourse` and `gates` through the ordinary report API.

Zone activity resolves the current authenticated namespace (anonymous users see live only). It projects sightings explicitly and passes reports through the existing public serializer; answer hashes, image fingerprints, inline private photo data and handover tokens are absent. Flagged/withdrawn reports are excluded from new report markers. The scene geometry is a local illustration, not an official venue map or evidence of a transit partnership.

New `tests/recovery-zones.test.ts` covers exact geometry, real counts, filters, unspecified areas, API/database place validation, privacy, namespace isolation, independent sightings and repeatable migration preserving old rows. The first isolated execution caught a SQL placeholder-count error; that error was corrected before integration. Final execution evidence is recorded by the root agent after the runner's Windows sandbox issue is resolved.


## Final recovery outcome

The preceding feature table records baseline findings. The repairs are now delivered:225 sequential tests,13/13 recovery gates and5/5 zone checks passed; production build/restart/handover passed; Firefox completed all five scenarios and manual token handover. Beacon and the local venue/SVG/list experiences are implemented. The responsive matrix, shared error/retry and graphics-loss checks, accessible controls and measured performance are recorded in TESTING, VISUAL_QA, PERFORMANCE and the generated artifacts. Baseline's transient subprocess timeout did not recur in the sequential integrated regression. No development data was used by tests or deleted.
