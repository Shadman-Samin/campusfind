# CampusFind interface architecture

CampusFind has one framework-free, hash-routed application at `/`. `/network.html` replaces its URL with the corresponding route; `/index.html` redirects to `/`. There is one account, header, mobile navigation, footer and theme. The campus API is the system of record; Beacon remains only an internal compatibility name.

## Routing and state

`public/js/app.js` resolves hashes and calls a page module. Its generation counter prevents a slow page from replacing a later navigation. It disposes an explorer before changing routes. The page sets `aria-busy` while loading, uses skeleton content, then focuses the main landmark. Unknown routes have a designed recovery action.

`core.js` holds the current authenticated user, public report list, place catalogue and current route. It supplies HTML escaping, Bangla text wrapping, one Asia/Dhaka formatter, report cards, timeline, dialog and toast helpers. Private proof and codes are not persisted. Public report drafts are scoped to the account in session storage; photos and private fields are excluded.

## Requests and rendering

The `api` helper uses same-origin credentials, JSON for text mutations and native `FormData` for photos. It exposes the server's human error message. HTML templates escape values before rendering. `events.js` delegates clicks and submissions; templates contain no event handlers or inline styles. Native dialogs provide focus containment and Escape; the helper restores the opener's focus.

`pages.js` renders home, feed, details and qualitative matches. `wizard.js` owns four steps and debounced match preview. `places.js` renders the directory and loads `explorer.js` only on that route. Opening an explorer imports the local 3D scene bundle. Every listed place has selectable scene zones. The accessible area/report directory remains available without WebGL; there is no separate 2D map. Reduced motion disables camera travel and damping. `recovery.js` renders private claim review and code handover. `account.js` owns settings, saved searches, inbox, desk and explanation. `presenter.js` is a docked, opt-in demo guide. `strings.js` owns English copy and state names; a complete Bangla interface is deferred and no partial language toggle is shipped. `art.js` is the original SVG sprite and theme-aware object artwork.

## One report across views

`GET /api/items` remains authoritative. The additive `src/routes/ui.ts` adapter maps broad campus zones to the place catalogue. Feed, place, explorer, matches and recovery all use the original item ID. There is no copied report or competing handover state to synchronise. Library reports belong to DIU, with broad campus placement instead of an invented library building. The catalogue includes DIU, Farmgate, Agargaon, Uttara Center Metro Area, Bashundhara City and Dhaka Medical College Hospital. Metro scenes share an explicitly illustrative station template; mall/hospital scenes use broad public-area orientation models. Places outside the known catalogue fall back to campus; this intentionally broad mapping is not a surveyed geolocation system.

The `/api/ui` additions also attach private case messages/problems and public sightings to campus reports, with participant/staff authorization. Withdrawn reports retain their history but leave public matching. Existing `/api/network` paths and tables remain for compatibility and isolated scripted scenarios. Historical network-only records are not automatically migrated or synchronized into campus reports. That service’s separate photo-fingerprint matcher, hashed-answer checks and text handover tokens do not describe the unified app’s campus matcher and six-digit pickup flow.

## Design and privacy

Styles load in the order `tokens.css`, `base.css`, `components.css`, `pages.css`. The explorer stylesheet is lazy. Local fonts cover Latin and Bengali. Theme tokens have independent light/dark values. The unlinked styleguide demonstrates the components.

The Node and Vercel builds first regenerate the local 3D bundle and run design checks; styles have no Tailwind compilation step. The browser runner owns a disposable server/database for Chromium and Firefox workflows. Generated screenshots and axe results are evidence to review, not substitutes for visual inspection or the demo-script rehearsal; their current results and limits are recorded in `UI_REDESIGN_REPORT.md`.

Claim questions require authentication at `/api/items/:id/claim-question`; public projections contain no verification prompt. Match listing and rescoring require ownership of either report, except staff. Codes are shown only to an approved claimant, never to the finder; the finder enters the code at physical handover. Screenshots mask private panels and pickup codes.
