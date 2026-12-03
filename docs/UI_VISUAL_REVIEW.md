# Visual review log

The archived `audit_screenshots/` home and mobile report images were opened before implementation. The first new matrix is generated from a disposable curated database by the runner, at 360/768/1280 pixels in light/dark themes. Private proof and pickup codes are masked. A full-page screenshot fixes the mobile tab bar at the viewport's initial bottom position; this is normal capture behaviour, not a mid-page layout element.

| Review | Severity | Finding | Correction |
|---|---|---|---|
| Initial mobile Home | P2 | Programmatic main focus drew a green outline around the whole page | Removed the main landmark outline; interactive focus rings remain |
| Initial mobile Home | P2 | Section headline squeezed beside the right action | Stack section headings and actions on phones |
| Initial mobile Home | P2 | Hero search field had a second inner border | Remove the inner control border in the compound field |
| Initial detail | P2 | New figure caption introduced default figure margins | Reset figure margins and preserve 4:3 media |
| Initial mobile Recovery | P2 | Claim title squeezed beside the long status pill | Stack nested claim headers at phone width |
| Initial mobile Profile | P1 | Wide saved-search action squeezed title into individual letters | Stack card section headers on phones |
| First gallery | P1 | Restored ISO input string passed through numeric timestamp conversion | Preserve local input strings, convert only numeric API timestamps |
| First gallery | P2 | Lazy offscreen photos appeared blank in full-page captures | Decode local images before saving the screenshot |
| First axe matrix | P1 | Schematic role=img contained interactive links | Expose schematic as a labelled group |
| First axe matrix | P1 | Icon-only modal Close lacked an accessible name | Add a Close dialog label |

The root reviewer opened real Home (360 light, 1280 light), Wizard (360 light, 1280 dark), and Matches (360 light) captures. The design reviewer additionally opened mobile reports, dark recovery, dark explorer and light styleguide captures. The final matrix and automated results are in `screenshots/final/` and `browser-metrics.json`. Final review-pass counts must be based on actual recaptures; this log does not claim that every edge state was manually inspected.
