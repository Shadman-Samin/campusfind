# CampusFind UI redesign

## Summary and final IA

The campus lifecycle is presented through one framework-free application. Primary desktop navigation: Home → Reports → Places → Matches → My Recovery; Report an item is the primary action. Account menu: Profile & settings, Saved searches, Notifications, How it works, staff Desk, Sign out. Mobile: Home, Reports, Report, Matches, Me.

## Decision log

1. This folder has no Git repository. No repository was initialised, branch fabricated or commits claimed. Ownership-isolated baselines and diffs are under `.test-tmp/*-redesign`; this substitutes for the unavailable phase commits and is a delivery limitation.
2. The new brief supersedes UI_3D_SPEC's Beacon brand, mono metadata, numerical score spine, inline simulation console and mosaic heights. The warm noticeboard system uses one CampusFind brand, forest green and daffodil accents, equal-height tag cards and qualitative leads.
3. **R2 bridge:** read adapters `/api/ui/places`, `/:id/activity`, `/:id/zone-activity` read campus items directly, projecting broad zones into existing venues. No records are copied and no scoring changed. Unknown broad zones fall back to campus; library counts roll up to DIU.
4. B1/B2/B3/B5 add authenticated claim questions, own-pair matching/rescoring, conservative public evidence bands and strict display-name updates. B4 humanises notification presentation; old records are composed into meaningful sentences in the client. Public private-proof fields remain restricted to authorized users.
5. To preserve network-only capabilities in the campus lifecycle, the additive UI case table supports participant-authorized protected messages, staff problem reports, sightings and report withdrawal. This is a minimal extension beyond B1–B8, required by R2/R3; authorization and state guards have runnable API checks.
6. The existing four local fonts satisfy OFL/self-hosting and Bengali coverage; no font dependency was added. Original SVG art replaces missing-photo blocks. Existing credited CC reference photos remain in the demo and render captions beneath images.
7. The language switch is withheld: proper Bengali report content/search work, but full chrome translation is next round. Common strings are in `public/js/strings.js`; a full extraction audit remains necessary.
8. Presentation Back/Next guide the narrative; they do not silently approve ownership. Reset only reconstructs the isolated network scenario, preserving campus records. This narrower presenter behaviour is recorded against R11.
9. Browser verification is exclusively the foreground runner, which owns disposable database/server lifetime. Baseline typecheck passed; the initial unit baseline had 224/227 passes during concurrent backend changes. Old audit screenshots were inspected. Original DOM browser baseline became unavailable after replacement, so it is not claimed.

## Acceptance evidence

Status tables and measured results are updated after the final gates below. Pass means demonstrated evidence, not merely implemented source.

| ID | Status | Evidence |
|---|---|---|
| R1 | Pending | Single index shell; network redirect; route browser checks |
| R2 | Pending | Campus read bridge and end-to-end feed/place/claim checks |
| R3 | Pending | Feature reachability review; cases/extensions and explorer |
| R4 | Pending | Delegated actions + browser controls |
| R5 | Pending | Hand-written stylesheet chain; static inline-attribute check |
| R6 | Pending | styleguide.html and DESIGN_SYSTEM.md |
| R7 | Pending | core.js date(), explorer shares formatter |
| R8 | Pending | Both-theme gallery and accessible toggle |
| R9 | Pending | Public qualitative bands and comparison disclosure |
| R10 | Pending | Every gallery route visible-text scan |
| R11 | Pending | Opt-in demo-only docked guide; narrower replay/reset noted |
| R12 | Fail | Common strings extracted; full template extraction incomplete; no half-translated toggle |
| R13 | Pending | 15 curated reports incl Farmgate backpack; isolated demo |
| R14 | Pending | Axe gallery / keyboard/dialog checks |
| R15 | Pending | 360/768/1280 screenshots plus 360/1280 workflow |
| R16 | Pending | Static gzip/font evidence and live lazy-3D checks |
| R17 | Pending | Small ES modules; UI_ARCHITECTURE.md |
| R18 | Pending | Local runtime assets; strict shell CSP |
| R19 | Pending | Full final build/unit/browser gates |
| R20 | Pending | Chromium and Firefox recovery flows |

| Defect | Status | Evidence |
|---|---|---|
| D1 | Pending | One shell/brand and old URL redirects |
| D2 | Pending | Presenter hidden by default; no page banners |
| D3 | Pending | Curated seed, test DB isolation, R10 scan |
| D4 | Pending | Human status mapping; no public IDs |
| D5 | Pending | Original category art and private review layout |
| D6 | Pending | Qualitative leads; no score toast |
| D7 | Pending | One Dhaka formatter |
| D8 | Pending | Five desktop links / mobile bottom bar |
| D9 | Pending | Local Bricolage, Instrument, Bengali; code-only mono |
| D10 | Pending | One wizard and styled photo/privacy control |
| D11 | Pending | Native mobile dialog sheet and toast layering |
| D12 | Pending | Plain public evidence and ranking disclosure |
| D13 | Pending | Collapsed filters, 2D default, collision pruning |
| D14 | Pending | Report-ranked directory and nonzero labels |
| D15 | Pending | Human notification sentences and deep links |
| D16 | Pending | Own-pair match API and user scoping test |
| D17 | Pending | Profile, saved/searches, notifications, staff Desk |
| D18 | Pending | Actionable illustrated empty states |
| D19 | Pending | Shared tokens/cards/themes |
| D20 | Fail | Full Bangla chrome intentionally deferred |
| D21 | Pending | Inline-free ES modules; Tailwind removed |
| D22 | Pending | Human toast and state copy |
| D23 | Pending | Mobile stacked comparison |
| D24 | Pending | Toast below dialog overlay, mobile safe area |

## Tests, performance and review

Final measurements and limitations are recorded here after the runner completes. Static first-load JS initially ~30 KB gzip; local fonts 246,132 bytes. Token contrast 58/58 combinations passed. These checks do not prove all rendered states.

## Next round

Matcher quality/calibration and image AI; identity verification/account recovery; hosting rehearsal, durable database and free-tier proof; API pagination/indexes; email outbox/retry; malware scanning; object storage. Complete English string extraction and all-or-nothing Bangla chrome. Independent human acceptance review of all edge states and presentation rehearsal.
