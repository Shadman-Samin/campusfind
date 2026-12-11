# CampusFind final presentation — delivery report

Rebuilt on December 9, 2026 from the verified December 5 facts and test evidence, with all screenshots recaptured from the live app. The previous deck, PDF and renders are preserved under `backup/deck-before-rebuild-20261208/`.

## Files

Paths are relative to `E:\campusfind\presentation\`.

| Deliverable | Path |
|---|---|
| Editable 10-slide presentation | `CampusFind_Final_Presentation.pptx` |
| PDF backup, 10 pages | `CampusFind_Final_Presentation.pdf` |
| 12 real full-view app captures | `shots/` |
| Backup screen recording, 75 seconds | `backup/demo.webm` |
| 25 examiner questions and answers | `QA_PREP.md` |
| Speaker assignments and 9:20 timing | `work/speaker_plan.md` |
| Full spoken notes, also embedded in PPTX | `work/speaker_notes.md`, `work/content.json` |
| Five empty diagram slots and exact sizes | `work/placeholders.md` |
| Screenshot provenance and redactions | `work/shots_manifest.md`, `work/shot_usage.json` |
| Capture runner and measured result | `work/recapture.cjs`, `work/recapture_result.json` |
| Asset credits and fixture exception | `CREDITS.md` |
| Source facts and measured test evidence | `work/facts.md`, `work/test_evidence.md`, `work/slide_evidence.json` |
| Slide renders and contact sheet | `rendered/` |
| Structural/integrity verification | `work/qa_machine.json`, `work/delivery_integrity.json` |

Do not distribute the whole `work/` directory: it contains disposable evidence and private raw captures.

## What changed in this rebuild

- **All screenshots recaptured.** The old ultra-wide fragment crops (some only 420 × 124 px) were replaced by 12 full 1600 × 900 views of the running app. Ten are placed on slides 1, 6 and 7; two are retained as extra evidence. The old crops are archived under `backup/deck-before-rebuild-20261208/old-shots/`.
- **Slide 1** now uses the product name as the visual title; the previous "Title Slide" heading and footer collision are gone. The ticket stub still identifies `No. 01 / 10` and `CAMPUSFIND / TITLE SLIDE`.
- **Slide 6** uses three full-view captures (matches, explorer, desk) with module labels instead of clipped slices.
- **Slide 7** is a 3 × 2 filmstrip of six full-view workflow screens with the thread behind the images; private proof and pickup digits are masked.
- **Slide 8** separates "Unit / integration" from "Recovery zones" (the old first row read "Unit; zones8/8") and keeps the evidence captions inside the margins.
- **Slide 10** uses evenly spaced, non-wrapping contribution bullets and three identical cards.

## What was verified

- Exactly 10 slides in the required order. Slides 2–10 carry the exact required section titles; slide 1's on-slide title is the product name "CampusFind", with "Title Slide" retained in the ticket stub and notes.
- Names and IDs correct on slides 1 and 10; three equal cards with four contribution bullets each.
- Notes on every slide with transitions and source paths; speaking time totals 560 s (9:20), blocks 3:00 / 3:15 / 3:05.
- Ten screenshots, none stretched; all diagram placeholders remain empty with original shape names and aspect ratios.
- No out-of-canvas shapes, no font below 14 pt, no caption/footer collisions; final render inspected on all 10 slides and re-rendered after repairs.
- PDF export has 10 pages; PPTX archive integrity previously passed and the rebuilt deck opens and renders through LibreOffice Impress.
- The fresh Farmgate report → match → private claim → review → approval → masked code → handover → returned flow completed in the disposable showcase; the consumed code was cleared. The capture runner stopped its own server and port 3001 was confirmed free.
- Only `presentation/` was modified. Application source, tests, root configuration and `data/campusfind.db` were not changed.

## Measured results and honest failures (unchanged from Dec 5)

| Check | Observed result |
|---|---|
| Unit/integration suite | 261/263 passed; 2 failed; 0 skipped |
| Recovery-zone suite | 8/8 passed |
| TypeScript and production build | Passed |
| Design check | 58/58 contrast pairs; other design gates passed |
| Production restart/handover | Passed local artifact lifecycle gate |
| Cached offline ONNX/runtime suite | 37/37 passed; remote downloads disabled |
| Focused browser recovery flows | 4/4 passed: Chromium/Firefox × desktop/mobile |
| Focused accessibility scans | 28 axe scans; zero serious/critical violations |
| Focused browser overall gate | Exit 1: seven Firefox unused font-preload warnings failed the strict warning gate |
| Full browser/3D suite | 20-minute watchdog timeout; coverage incomplete |
| Fresh campus lexical evaluation | Relevant result in saved top five for 30/30 positive queries; correct first for 20/30; suggestions still shown for 6/10 no-match queries |

The two unit failures concern production showcase provisioning. Browser acceptance is labelled **PARTIAL** on slide 8; focused successes do not turn failed gates into passes. These are synthetic corpus results, not field accuracy or campus impact measurements. The historical network matcher numbers are not presented as campus matcher results.

## Exceptions and items to double-check

1. **Item fixtures are illustrations, not photographs.** `src/db/photos/ATTRIBUTION.md` identifies all bundled JPEGs as illustrations. The app's real screens show that artwork; nothing was faked or relabeled. All filenames are in `CREDITS.md`.
2. **Diagram insertion remains required by design.** Slide 4 has one empty architecture slot and slide 5 has four empty design slots; no diagrams were drawn.
3. **Individual authorship needs team confirmation.** The repository establishes modules, not historical personal authorship. Slide 10 is labelled "proposed".
4. No reliable course code or instructor name was found; the deck uses **Capstone Project**.
5. Cloud embedding calls, hosted durability/load, production SMTP delivery and student field accuracy were not established by this local run. The demo and corpus evaluation used the lexical fallback.
6. The 3D explorers are illustrative orientation scenes, not surveyed maps or venue partnerships.
7. App fonts are WOFF2 assets but not installed for PowerPoint; the deck uses Segoe UI / Consolas fallbacks.
8. Private proof and pickup digits are masked in deck screenshots. The older backup recording blurs sensitive segments with explanatory captions.
9. A timed human rehearsal is still required; automation and the backup recording do not substitute for it.

## Rehearse the live demo

```powershell
Set-Location E:\campusfind\presentation\work\demo_app
npm ci
npm run demo
```

Open `http://localhost:3001/` with separate student and finder browser profiles. Demo accounts: `student@diu.edu.bd`, `finder@diu.edu.bd`, `desk@diu.edu.bd`; password `demo1234`. Show the open Farmgate light-grey canvas backpack, its match explanation, submit private proof without projecting it, approve in the finder profile, reveal the code only in the student profile, enter it in the finder profile, then show both reports returned. Keep the live portion to two minutes. If it fails, play `backup/demo.webm` or use the six-step filmstrip on slide 7. Restart `npm run demo` for a fresh story and stop any server on port 3001 before starting another. Do not use `npm run dev` for this rehearsal.
