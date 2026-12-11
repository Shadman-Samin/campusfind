# CampusFind presentation capture manifest (rebuild, December 2026)

## Provenance

All 12 screenshots in `shots/` were recaptured from the live isolated CampusFind showcase on port 3001 with Chromium at **1600 × 900, device scale 2, light theme**, using the seeded disposable demo database. The capture runner `work/recapture.cjs` started and stopped its own server; no application source, tests, config or development database were changed. The Farmgate light-grey canvas backpack story ran end to end: report → match → private claim → finder review → approval → masked pickup code → handover → returned. The final API check confirmed the claim was `COMPLETED` and the pickup code consumed.

## Authenticity and privacy

- Every image is a real, full-view capture of the running app — no mockups, generated art, hand-drawn screens or fabricated workflow states.
- Private ownership answers, the finder's private detail and the six pickup digits were replaced **in the browser DOM only** with `•••••• — hidden for presentation` (digits: `•• •• •• •• •• ••`) before capture. The app and database were not edited.
- The claim form was captured before any answer was typed, so no private answer appears at all.
- Full-resolution uncompressed originals remain under `work/private_evidence/` for audit and are not distribution assets. Raw recordings from the earlier capture remain in `work/private_evidence/`; `backup/demo.webm` is the privacy-safe offline fallback and still contains a few illustrative item views.
- `src/db/photos/ATTRIBUTION.md` identifies the bundled item JPEGs as illustrations. The screenshots therefore show the real app with its real seeded artwork; no photographic fixture was invented or substituted. See `CREDITS.md`.
- The owner recovery view was reloaded from the server before the pickup-code capture to avoid stale SPA state; the code panel shows `Ready for handover`.

## Captures and deck usage

| File | Screen and evidence | Deck slide |
|---|---|---|
| `shots/01-home.png` | Place-first home, search and campus place directory | 1 |
| `shots/02-reports.png` | Reports filtered to `canvas backpack`; real seeded records | supplementary |
| `shots/03-report.png` | Found Farmgate backpack, public detail and claim action | 7 |
| `shots/04-matches.png` | Two public reports and the plain-language ranking explanation | 6, 7 |
| `shots/05-claim.png` | Private ownership question with an empty answer field | 7 |
| `shots/06-review.png` | Finder review; both private details masked | 7 |
| `shots/07-approved.png` | Approved claim, handover form and empty code boxes | 7 |
| `shots/08-code.png` | Approved pickup panel with the six digits masked | 7 |
| `shots/09-returned.png` | Completed handover; both reports returned | 7 |
| `shots/10-multilingual.png` | Bangla lost report matched to an English found report | supplementary |
| `shots/11-explorer.png` | DIU place explorer running in the app | 6 |
| `shots/12-desk.png` | Campus desk review queue and safe-keeping register | 6 |

The deck references 10 of these via `work/shot_map.json`; `02-reports.png` and `10-multilingual.png` are retained as extra authentic evidence. The previous fragment crops were moved to `backup/deck-before-rebuild-20261208/old-shots/` and are no longer used.

Final deck image geometry and per-slide placement are recorded in `work/shot_usage.json`.
