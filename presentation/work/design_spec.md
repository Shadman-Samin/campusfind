# CampusFind presentation design specification

Derived from docs/DESIGN_SYSTEM.md, public/tokens.css, public/base.css, public/components.css and logo/ on 2026-12-05. No default PowerPoint theme. Native editable shapes/text. All diagrams remain empty labeled slots.

## Palette
| Role | Hex | Use |
|---|---|---|
| Chalk surface | #FBFDFC | Main content background (cool near-white) |
| Noticeboard background | #EDF2F0 | Ticket stub / quiet surrounding area |
| Raised surface | #E1E9E6 | Empty diagram fill / quiet panels |
| Ink | #12262B | Content text |
| Muted ink | #4D6166 | Captions and evidence labels |
| Hairline | #C5D2CD | Borders/perforations |
| Forest | #164D3D | Single restrained accent / emphasis / thread |
| After-hours | #0D1418 | Title and demo backgrounds |
| Night surface | #141E24 | Screenshot framing on dark slides |
| Night ink | #E9F1EE | Dark slide text |
| Night muted | #A3B5B8 | Dark captions |
| Night sage | #8FE3B0 | Same semantic accent in dark mode |

Do not add vermilion/yellow as a second decorative accent. Native app screenshot colors remain authentic. The brief says warm off-white, but exact app palette is cool chalk white; using #FBFDFC follows the more specific app-derived identity.

## Type
- Display: Bricolage Grotesque Semibold, 36–44 pt; title product can be larger if it fits.
- Body: Instrument Sans Regular/Medium, 22–26 pt.
- Data/ticket/code: JetBrains Mono 14 pt minimum for ticket metadata; code accents spaced and explicitly examples, not fabricated live codes.
- Bengali screenshot content uses the app's Noto Sans Bengali. Slide prose is English.
- Local WOFF2s and OFL licenses copied into assets/fonts. Builder may convert to TTF inside presentation/work if its renderer requires it; use the confirmed available Segoe UI Semibold / Segoe UI / Consolas fallback in this deck; do not install fonts outside presentation.
- Renderer check: Windows has Segoe UI, Arial and Consolas; app font families are not installed. Root will use Segoe UI Semibold for headings, Segoe UI for body and Consolas for ticket metadata. Document this fallback.\n- Source files are variable fonts. Use installed/converted fonts consistently and render-check; do not assume WOFF2 embeds in PowerPoint.

## Grid and margin
- 16:9 canvas, exactly 13.333 × 7.5 inches.
- Top ticket band preferred: 0.42 inch height; left content margin 0.55, right 0.55; title starts y=0.68.
- Footer y≈7.08, height 0.22 with concise source/caption if needed.
- 12 columns across usable 12.233 inch width; gutter 0.18. Align all cards and images to the grid.
- Content title y≈0.7, 36–40 pt; content starts y≈1.55 and ends by 6.85.
- Generous whitespace; no more than six bullets, each at most 12 words. Use rows/callouts to fit exact brief elements, not paragraphs or tiny text.

## Claim-ticket motif
- Every slide: slim top ticket stub, “No. 04 / 10” at left in mono; section descriptor at right in mono; dashed/perforated hairline underneath.
- Title/demo may use six spaced monospace digits only as obvious “PICKUP CODE” styling or source screenshot; safer abstract “● ● ● ● ● ●” avoids fictitious measured data. Do not publish an active pickup code.
- Thin native forest/sage thread only on title, demo filmstrip and conclusion. It is a decorative connector, never an architecture diagram.
- No imported icon packs, emoji, clip art, illustrations or decorative art. Existing product logo is branding; ticket shape is preferable to imagery where current logo provenance is AI-assisted.

## Screenshots
- Actual running seeded app at 1600×900, DPR 2, PNG source; no distortion. Use contain or careful crops preserving content; keep source captures.
- Rounded rectangular framing with hairline border and modest shadow; captions ≥14 pt.
- Prefer focused crops of public descriptions, matching explanation and status screens for readable half-slide views.
- Important exception: current report JPEG fixtures are illustrations, not photographs. Do not crop them into standalone imagery or call them photos. No replacement/fake image. Record inability to satisfy photo constraint in final report. See facts.md.
- Only synthetic demo proof/code may appear in requested protected screenshots if explicitly permitted by parent/user brief; safer mask protected content and keep final reports/notes free of active secrets. Do not place private source fields into assets.

## Placeholder style
- Empty rectangle, light fill #E1E9E6, dashed border #C5D2CD, centered 22 pt label.
- Name includes exact pixel slot sizes and purpose, e.g. PLACEHOLDER_ERD_XXXXxYYYY; builder writes final sizes to placeholders.md.
- No internal sample boxes, symbols, arrows or lines.
- Slide 4: one large architecture slot; slide 5: four equal 2×2 slots (Use Case, DFD Level 1, ERD, claim-to-return sequence).

## Assets exported
- assets/campusfind-logo.svg (exact source logo copy)
- assets/campusfind-mark.svg (exact source mark copy)
- assets/campusfind-favicon.svg (exact source favicon copy)
- assets/fonts/*.woff2 and adjacent OFL files (exact source copies)
- No new photo, illustration, icon or motif image was generated. Motif is native PowerPoint geometry.

## QA expectations
- 22 pt body / 14 pt caption minimum, exact 10-slide titles/order, equal contribution cards, source-derived numbers.
- Dark slide contrast uses night ink/sage; light text uses ink/forest. Do not use low-contrast border color for text.
- Render every slide and inspect; no auto-fit to tiny text. Keep actual screenshots sharp and native text editable.
