# Visual QA — rebuilt deck, December 9, 2026

Rendered `CampusFind_Final_Presentation.pptx` to PDF with LibreOffice Impress, then to `rendered/01.png`–`10.png` at 1440 px wide plus `rendered/contact_sheet.png`. Every slide was inspected at full size and in the contact sheet.

## First pass

| Slide | Observation | Action |
|---|---|---|
| 1 | Product hero, team table and university lines clear of the footer; full-view home capture framed correctly | none |
| 2–5 | Consistent margins, readable hierarchy; five diagram slots genuinely empty | none |
| 6 | Full-view captures readable; module list balanced | none |
| 7 | Story and live-demo labels overlapped the first row; step labels collided with images; thread crossed image edges | moved labels, reduced image height, placed thread between rows |
| 8 | Split result row and compact captions fit inside margins | none |
| 10 | "Claim linkage and review" and "Pickup codes and return" wrapped into adjacent bullets | widened cards and shortened those two bullets |

## Second pass (final)

Final renders confirm no overlap, clipping or out-of-canvas shapes. Captions sit below their images; private values in `SHOT_06-review`, `SHOT_07-approved` and `SHOT_08-code` are masked with `••••••`. Slide 1 uses "CampusFind" as the on-slide title while the stub still reads `CAMPUSFIND / TITLE SLIDE`. Machine checks in `work/qa_machine.json`: 10 slides, 10 notes, no font exceptions, no out-of-bounds shapes, 5 placeholders, 3 identical contribution cards, 10 PDF pages.

Remaining caveat: seeded item images are illustrations, not licensed photographs; no substitution was made.
