# CampusFind interface architecture

CampusFind has one framework-free, hash-routed application at `/`. `/network.html` replaces its URL with the corresponding route; `/index.html` redirects to `/`. There is one account, header, mobile navigation, footer and theme. The campus API is the system of record; Beacon remains only an internal compatibility name.

## Routing and state

`public/js/app.js` resolves hashes and calls a page module. Its generation counter prevents a slow page from replacing a later navigation. It disposes an explorer before changing routes. The page sets `aria-busy` while loading, uses skeleton content, then focuses the main landmark. Unknown routes have a designed recovery action.

`core.js` holds the current authenticated user, public report list, place catalogue and current route. It supplies HTML escaping, Bangla text wrapping, one Asia/Dhaka formatter, report cards, timeline, dialog and toast helpers. Private proof and codes are not persisted. Public report drafts are scoped to the account in session storage; photos and private fields are excluded.

## Requests and rendering

The `api` helper uses same-origin credentials, JSON for text mutations and native `FormData` for photos. It exposes the server's human error message. HTML templates escape values before rendering. `events.js` delegates clicks and submissions; templates contain no event handlers or inline styles. Native dialogs provide focus containment and Escape; the helper restores the opener's focus.

`pages.js` renders home, feed, details and qualitative matches. `wizard.js` owns four steps, debounced match preview and an optional public location picker. `places.js` renders the directory and loads `explorer.js` only on that route. An explorer opens in 2D through `venue-map.js`, which loads the bundled Leaflet runtime and external OpenStreetMap tile images. Explicitly choosing 3D imports the local scene bundle. Every listed place has selectable scene zones; the accessible area/report directory remains available if map loading or WebGL fails. Reduced motion disables 3D camera travel and damping. `recovery.js` renders private claim review and code handover. `account.js` owns settings, saved searches, inbox, desk and explanation. `presenter.js` is a docked, opt-in guide when demonstration accounts are enabled. `art.js` is the original SVG sprite and theme-aware object artwork.

`strings.js` combines English copy and state names with `bn-strings-part1.js`, `strings-bn-forms.js` and `strings-bn-rest.js`. The shipped header toggle updates the document language, interface labels and locale formatting, and persists the preference in `campusfind-language`. User-authored report content stays in its original language; some server errors and map diagnostics remain English. Switching the interface language does not translate reports.

## One report across views

`GET /api/items` remains authoritative. The additive `src/routes/ui.ts` adapter maps broad campus zones to the place catalogue. Feed, place, explorer, matches and recovery all use the original item ID. There is no copied report or competing handover state to synchronise. Library reports belong to DIU, with broad campus placement instead of an invented library building. The catalogue includes DIU, Farmgate, Agargaon, Uttara Center Metro Area, Bashundhara City and Dhaka Medical College Hospital. Metro scenes share an explicitly illustrative station template; mall/hospital scenes use broad public-area orientation models. Places outside the known catalogue fall back to campus; this intentionally broad mapping is not a surveyed geolocation system.

The `/api/ui` additions also attach private case messages/problems and public sightings to campus reports, with participant/staff authorization. Withdrawn reports retain their history but leave public matching. Existing `/api/network` paths and tables remain for compatibility and isolated scripted scenarios. Historical network-only records are not automatically migrated or synchronized into campus reports. That service’s separate photo-fingerprint matcher, hashed-answer checks and text handover tokens do not describe the unified app’s campus matcher and six-digit pickup flow.

`src/services/map-location.ts` projects only shared geographic locations: explicit exact points, approximate public areas or known zone/venue fallbacks. Hidden locations return no pin. Approximate report locations are snapped before storage; 3D scene positions never become geographic coordinates. `GET /api/ui/nearby` filters public `OPEN`/`CLAIMED` Found reports by the requested 250 m, 500 m or 1 km radius plus the origin/result uncertainty. These results are leads within shared public areas, not precise distances to an item.

## Demonstration modes

Local `DEMO_MODE=true` enables demonstration accounts and compatibility `/api/network/demo/*` scenario controls; production rejects this setting. `npm run demo` uses a new disposable database on every launch. Production `SHOWCASE_MODE=true` instead provisions missing public demonstration accounts without replacing existing accounts or report history. Its desk account has staff access, and actions use the configured durable database. `/api/auth/me` exposes account availability as `demoEnabled`, which also enables the opt-in docked guide and its ordinary account sign-ins in either mode. Guide Reset/Replay change only session-local narrative progress; production keeps network fixture reset/play endpoints disabled.

## Design and privacy

Styles load in the order `tokens.css`, `base.css`, `components.css`, `pages.css`. The explorer and Leaflet stylesheets are lazy. Local fonts cover Latin and Bengali. Theme tokens have independent light/dark values. The unlinked styleguide demonstrates the components. Scripts, bundled photos, icons and 3D geometry are local; the 2D explorer and report location picker load their basemap from `tile.openstreetmap.org`. Tile availability requires network access, while reports remain available through the app's API and companion directory. Browser checks substitute tile images and do not verify the live tile service.

The Node and Vercel builds first regenerate the local 3D bundle and run design checks; styles have no Tailwind compilation step. Development, demo and browser commands also regenerate the bundle before starting. The browser runner owns a disposable server/database for Chromium and Firefox workflows. Generated screenshots, metrics and axe results stay local and are ignored by Git. See [the README](../README.md) for verification commands.

Claim questions require authentication at `/api/items/:id/claim-question`; public projections contain no verification prompt. Match listing and rescoring require ownership of either report, except staff. Codes are shown only to an approved claimant, never to the finder; the finder enters the code at physical handover. Screenshots mask private panels and pickup codes.
