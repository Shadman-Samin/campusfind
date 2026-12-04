# MASTER PROMPT: CampusFind Final Presentation (PPTX)

## ROLE
You are the lead orchestrator. Build the final capstone presentation deck for the project in this repository (CampusFind, "AI-Based Lost and Found Matching System"). You have the full codebase, so every claim, number, module name and screenshot in the deck must come from the real project. Never invent features, metrics or test results.

## HARD RULES
1. Do not modify application source code, tests, configs or the dev database (`data/campusfind.db`). Put all work in a new folder: `/presentation` (with `/presentation/work` for intermediate files).
2. Use the isolated demo showcase (`npm ci`, then `npm run demo`, port 3001; it creates a disposable DB each launch). For any test run, use distinct `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT` and `DATABASE_URL` values. Never run two servers on the same port.
3. No fabricated data. If a test fails or a number is unavailable, report it honestly. Do not hide it and do not guess.
4. All diagrams stay EMPTY PLACEHOLDERS (see Diagram Placeholders). Do not draw, generate or auto-create any UML, DFD, ERD or architecture diagram.
5. Screenshots must be REAL captures of the running app using its real seeded report photos (the licensed real-photograph fixtures in the project). No illustrations, no AI-generated art, no mockups, no hand-drawn "screenshots". If any fixture image in the app is an illustration or placeholder rather than a real photo, do not fake a replacement. List it in the final report.
6. Non-screenshot imagery: use none, or only real licensed photographs (Unsplash, Pexels, Wikimedia Commons) with the license recorded in `/presentation/CREDITS.md`. No clip-art, no stock icon packs, no emoji, no illustrations.
7. Slide text language: clean, professional English.

## TEAM (Title slide + Contributions slide)
Group: Team 3, Section 44_B2. Daffodil International University, Department of Software Engineering.

- Shadman Samin: 251-35-536
- Nusrat Jahan Neha: 251-35-418
- Jannatul Ferdous Mim: 251-35-079

Find the course name/code and instructor requirements in the repo docs (proposal, README, docs/). If not found, write "Capstone Project" only.

## COURSE REQUIREMENTS (follow exactly)
- 20 marks, group presentation, 8–10 slides (build exactly 10, no appendix slides).
- 15 minutes: 10 min presentation and demo, 5 min Q&A.
- Slide order and titles:
  1. Title Slide
  2. Problem Statement & Objectives
  3. Requirements & Scope
  4. System Architecture
  5. System Design
  6. Implementation
  7. System Demonstration
  8. Testing & Results
  9. Conclusion & Future Work
  10. Individual Contributions
- Guidelines: simple, readable slides; concise points, diagrams and screenshots instead of paragraphs; all members present; explain rather than read; test beforehand and keep a backup of screenshots or a short recording; present what was actually designed, implemented and tested.

## SUBAGENT PLAN
Do not do everything yourself; keep each subagent's context small. Handoff by files in `/presentation/work`. Each subagent returns at most 15 lines to you: what it produced, file paths, open issues.

**Wave 1 (parallel):**
- **A "Recon":** read `README.md`, `docs/*`, `PROJECT_AUDIT*.md`, `explanation.md`, `AGENTS.md`, `src/`, `api/`, `tests/`, `package.json`, and any proposal/block-diagram/Gantt/CEP files. Produce `work/facts.md`: problem and motivation, objectives, users, functional and non-functional requirements, scope and out-of-scope, architecture components, tech stack, real module list (with file paths), data entities, key design decisions and why, limitations, future work. Mark each fact with its source file.
- **B "Visual identity":** read `docs/DESIGN_SYSTEM.md`, `public/tokens.css`, `base.css`, `components.css`, fonts and `logo/`. Produce `work/design_spec.md` (palette, fonts, grid, components, motif rules, see Visual Identity) and export reusable assets (logo, cropped motifs) to `work/assets`.
- **C "Test evidence":** run `npm test`, `typecheck`, `test:browser`, `check:design`, `test:production`, `test:zones` and any matching-evaluation script (see `docs/phase*-readiness.md` and `docs/UI_REDESIGN_REPORT.md`). Save raw outputs and write `work/test_evidence.md` with real counts, browsers covered, pass/fail, matching-evaluation figures and notable findings. Skip `npm run test:local` if it needs a large model download; say so.
- **D "Screenshots":** follow `docs/DEMO_SCRIPT.md`. Use Playwright with two separate browser contexts (student and finder; demo accounts are in the README). Save to `/presentation/shots/NN-name.png` and write `work/shots_manifest.md` (file, screen, what it proves, suggested slide). Also record a short backup screen recording (60–120 s) of the full claim-to-return flow to `/presentation/backup/demo.webm`.

**Wave 2 (after wave 1):**
- **E "Content":** using `facts.md`, `test_evidence.md` and `shots_manifest.md`, write `work/slides.md` (final on-slide text for all 10 slides) and `work/speaker_notes.md` (spoken script per slide, with timing and speaker).
- **H "Q&A prep":** write `/presentation/QA_PREP.md`: 25 likely examiner questions with short, accurate answers about design choices, implementation, and testing. Tag each with the responsible member.

**Wave 3:**
- **F "Builder":** build the PPTX from `slides.md`, `design_spec.md`, assets and shots.

**Wave 4:**
- **G "QA":** render every slide to PNG (LibreOffice or equivalent) and inspect each one visually. Check text overflow, overlap, tiny fonts, low contrast, blurry images, inconsistent margins, wrong names or IDs. Send a fix list to F. Repeat until clean.

## SCREENSHOT SPEC (subagent D)
- Viewport 1600x900 (16:9), deviceScaleFactor 2, PNG, no browser chrome, no dev overlays or console, no cookie banners.
- Use only seeded demo data. Do not capture secrets or env values.
- Capture:
  - home/place-first search
  - report list with real item photos
  - report detail
  - matches view with the plain-language explanation
  - private ownership proof / claim form
  - finder review of the claim
  - approved claim with the pickup code
  - pickup completed (resolved)
  - the 3D venue explorer (one DIU view, one Uttara/Metro view)
  - staff/desk view
  - light theme as primary and one dark-theme shot
  - a Bangla or Banglish report matching an English one, if the demo supports it (shows the multilingual feature)
- The core story is the Farmgate grey canvas backpack (lost then found, then claim, review, approve, code, pickup). Capture it step by step, in order.
- Check each shot is sharp and readable at half-slide size. Retake if text is unreadable.

## TEST EVIDENCE (subagent C)
Slide 8 shows only what C actually measured. Show suite name, result and count in a compact table, plus the matching-evaluation numbers from the repo docs (cite which doc). Include Chromium and Firefox coverage, the accessibility check, and the production restart test, if they pass. Include one or two honest findings (a bug caught, a limitation).

## VISUAL IDENTITY (subagent B, with F following it)
Goal: simple, clean, but with real personality that fits a lost-and-found product. Not a template.

- Derive colors, fonts and tone from the app's own design system so the deck feels like the same product. Do not use any default PowerPoint theme.
- **Concept: "the claim ticket."** Each slide carries a slim ticket stub on the left or top edge with the slide number as a ticket number (for example "No. 04 / 10"), a thin perforation line, and the section name set small in monospace. Use the six-digit pickup code styling (monospace, spaced) as a recurring accent, for example on the title and demo slides.
- **Signature motif:** a thin "thread" line that links two items (lost to found), used sparingly: one connector on the title slide, one in the demo filmstrip, one in the conclusion. Not on every slide.
- **Layout:** 16:9 (13.333 x 7.5 in), generous whitespace, 12-column grid, consistent margins. Title top-left, one idea per slide. Warm off-white background for content slides, ink-dark for title and demo slides if the design system supports it.
- **Type:** use the app's fonts if they can be installed or are available on this PC. Otherwise pick the closest pair and set safe fallbacks. Titles 36–44 pt, body 22–26 pt, captions 14 pt minimum. Max 6 bullets per slide, max 12 words per bullet. No paragraphs on slides.
- **Screenshots:** placed with rounded corners, a hairline border and a soft shadow, aligned to the grid, never stretched. Add a short caption under each.
- **Banned:** gradient blobs, glassmorphism, stock icons, emoji, clip-art, centered-everything layouts, walls of text, decorative animation. Transitions: none or a plain fade.
- One restrained accent color, used consistently for emphasis and the thread motif.

## SLIDE-BY-SLIDE SPEC
All content must come from `facts.md` and be accurate.

**Slide 1, Title:** "CampusFind" large, subtitle "AI-Based Lost and Found Matching System", "Capstone Project · Final Presentation", Team 3 · Section 44_B2, university and department, a clean 3-row table of member names and IDs, and one hero screenshot or the ticket motif.

**Slide 2, Problem Statement & Objectives:** real-life problem (use only what the repo/proposal supports: scattered reporting, mixed English/Bangla/Banglish descriptions, privacy risk when sharing IDs and cards, false claims, no safe handover), motivation, and 4–5 clear objectives. No statistics unless the repo cites a source.

**Slide 3, Requirements & Scope:** target users (students, finders, campus desk staff), top 6 functional requirements, 3–4 non-functional (privacy, multilingual, usability/accessibility, deployability), and an in-scope vs out-of-scope split taken from the proposal and README.

**Slide 4, System Architecture:** major components as short labeled points (frontend, API, database, AI matching engine with pluggable embedding providers, media privacy, 3D explorer, deployment) and the tech stack as a compact row. One large EMPTY architecture diagram placeholder.

**Slide 5, System Design:** a 2x2 grid of four EMPTY diagram placeholders: Use Case Diagram, Data Flow Diagram (Level 1), ERD, Sequence Diagram (claim-to-return). Beside or below them, 3–4 short "design decision" callouts with the reason for each (hybrid multi-signal scoring, claim linking one lost report to one found report, private proof separate from public text, 24-hour pickup code with lockout).

**Slide 6, Implementation:** implemented modules (taken from the real code), key features, and 3–4 real screenshots. Each screenshot has a one-line caption.

**Slide 7, System Demonstration:** the core workflow as a numbered filmstrip of 6–7 real screenshots (report, match, claim with proof, review, approve, pickup code, resolved) joined by the thread motif, plus a small "LIVE DEMO" cue box with the exact run commands and URL. Presenter note: do the live demo in 2 minutes, fall back to the backup recording if anything breaks.

**Slide 8, Testing & Results:** compact results table, matching-evaluation highlights, browser/accessibility/production checks, 2–3 key findings.

**Slide 9, Conclusion & Future Work:** achievements, honest limitations (from the docs), and realistic improvements.

**Slide 10, Individual Contributions:** three equal-width cards, one per member. Rules in Individual Contributions below.

## DIAGRAM PLACEHOLDERS
- A rectangle with a dashed border, light fill, a centered label ("UML Use Case Diagram: insert here"), and exact size notes in the shape name (for example `PLACEHOLDER_ERD_1920x1080`).
- Aspect ratio matches the final slot so a pasted image drops in without distortion.
- Leave them genuinely empty. No sample boxes or lines inside.
- List all placeholders and their slot sizes in `work/placeholders.md`.

## INDIVIDUAL CONTRIBUTIONS (slide 10)
- Split EQUALLY across the three members: same number of bullets (4 each), similar weight and length, same card size. Add one line: "All members contributed equally across design, implementation and testing."
- Derive three balanced work areas from the real codebase, for example:
  1. frontend UI and 3D explorer
  2. backend API, authentication, claims and handover
  3. AI matching engine, media privacy, testing and documentation

  Adjust so no member's list looks heavier than the others.
- Give each member a short role title and 4 concrete bullets naming real modules or deliverables.
- Write the draft split in `work/contribution_split.md` for the team to review.

## SPEAKER NOTES AND TIMING (10 minutes total)
- Put full spoken notes in each slide's PowerPoint notes field. Plain sentences, about 130 words per spoken minute.
- Suggested time: S1 0:20, S2 1:00, S3 0:50, S4 0:50, S5 1:10, S6 1:00, S7 2:00 (live demo), S8 0:50, S9 0:40, S10 0:40. Total 9:20, leaving a 40 s buffer.
- Assign speakers so each member talks about 3:00 (±0:15) in contiguous blocks, matching the section each member contributed to. Mark the speaker's initials on each slide's notes and in `work/speaker_plan.md`.
- The slide text is the skeleton. The notes carry the explanation, so the content is enough to fill the time without crowding the slide.
- Add a "Transition" line at the end of each note that hands over to the next speaker.

## BUILD SPEC (subagent F)
- Use the pptx skill/tooling you have (python-pptx or pptxgenjs). Native, editable text boxes and shapes only. No full-slide flat images for text.
- Name shapes clearly (`TITLE`, `BODY`, `SHOT_03`, `PLACEHOLDER_ERD`, etc.).
- File: `/presentation/CampusFind_Final_Presentation.pptx`. Also export a PDF copy `/presentation/CampusFind_Final_Presentation.pdf` for backup.
- Keep file size reasonable (compress shots to under about 400 KB each if possible, without visible loss).

## QA CHECKLIST (subagent G, must pass before you finish)
- [ ] Exactly 10 slides in the required order with the exact required titles.
- [ ] Names and IDs identical to the list above.
- [ ] No text overflow or overlap, body text at least 22 pt, captions at least 14 pt.
- [ ] All screenshots real, sharp and unstretched. No illustrations.
- [ ] All diagram placeholders empty and correctly sized.
- [ ] Every number on slides 6 and 8 traceable to `facts.md` or `test_evidence.md`.
- [ ] Contributions are visually and numerically equal.
- [ ] Speaker notes present on all slides and timing totals 9:20–10:00.
- [ ] Contrast readable on a projector (check the worst slides at small size).

## FINAL REPORT (return to me when done)
1. File paths: PPTX, PDF, shots folder, backup recording, `QA_PREP.md`, speaker plan, placeholders list, `CREDITS.md`.
2. Anything that failed, was skipped or could not be verified (tests, photos, missing docs).
3. Any claim in the deck that I should double-check manually.
4. Exact commands to rehearse the live demo.
