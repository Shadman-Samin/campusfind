# Matches polish verification

Completed all changes in the requested order, with one `matches:` commit per change (1–6 and 7a–7f). No changes were reverted. The existing layout, Lost/Found pairing, fonts and colors were retained, with the requested green treatments replacing purple in Matches. No dependencies, matching/ranking logic, backend code or API behavior changed.

## Safety and scope

The existing changes were checkpointed as `chore: checkpoint before matches polish` (`5107fa8`). The tag `pre-matches-polish` identifies that checkpoint; work is on `matches-polish`, created from `development`.

Concurrent homepage work was preserved. Matches edits were prepared in isolated copies and merged using diffs against their baselines. One concurrently captured homepage copy hunk was removed from the local polish commit history while preserving the working file. The workspace may contain unrelated homepage changes and generated build artifacts; they are excluded from the polish commits.

For individual rollback, use `git log --oneline pre-matches-polish..matches-polish` and `git revert <commit>`. The tag preserves the complete starting checkpoint. Preserve concurrent work before any full reset.

## Components and available data

- Page and match rendering: `public/js/pages.js`, `matches()` and the extracted view helpers.
- Shared report card and image: `public/js/core.js`, `card()` and `art()`.
- English: `public/js/strings.js`.
- Bengali: `public/js/bn-strings-part1.js`, `public/js/strings-bn-forms.js`, and `public/js/strings-bn-rest.js`, merged by `strings.js`. All 34 new Matches string keys have Bengali translations.

Each match receives `id`, `score`, `reasons`, `evidence`, `distinctive`, `band`, `plainReasons`, `lostReport`, and `foundCandidate`. Evidence includes `fields` entries with `key`, `state`, `lost`, and `found`, plus public shared/different/missing summaries.

Each report provides `id`, `title`, `type`, `category`, `zone`, `publicSubplace`, `location`, `description`, `custody`, `sensitive`, `publicImageUrl`, `visualType`, `step`, `status`, `occurredAt`, `createdAt`, and reporter identity (`anonymous`, `isOwn`, `userId`, `reporter`). There are no structured color or item-attribute fields. The Matches template uses public data only.

## Data-dependent decisions

- Chips mirror existing true signals: equal category/place ignoring case, incident times less than 48 hours apart, and the existing `distinctive` flag. Full original ranking explanations remain in the expandable section. Category/place chip values avoid duplicate Shared rows.
- Strong/Possible retain the existing `distinctive` plus English API band classification. Comparing the API band against the English constant also corrects Bengali strength display. Sorting/filtering happen only in the view and preserve order inside each group.
- Differences use category/place entries already in comparison evidence, with existing structured report values as fallback when evidence is unavailable. Both values must exist and differ. Literal title/description wording is not treated as a reliable item-attribute difference. The seeded pairs have matching category/place values, so no differences line is fabricated; a fixture verifies a genuine place difference. No wallet fastening or color is inferred.
- Time gaps use the existing `occurredAt` incident timestamps. Unknown/invalid incident times suppress the line. Existing per-card timestamps and their creation-time fallback remain. Tests cover 25 minutes after, 10 minutes before, nearly simultaneous reports, one/two days, and Bengali numerals.
- No translation utility or endpoint exists. Translate is a disabled, labelled link with a localized Coming soon tooltip, shown on both sides of a Bengali/English mismatch. It makes no request.
- There is no dismissible-banner pattern, so the single slim demo banner remains visible in demo mode. Other pages retain their existing card labels.
- Privacy labels use `sensitive && publicImageUrl`; the public image and its blur remain unchanged.
- Match image frames use 16:10 with centered cover photos. Screenshot review confirmed the backpack, keys, wallets, ID and earbuds remain recognizable without losing important item content.
- Last checked records successful Matches-fetch completion. Relative text updates every 30 seconds without polling; Check for updates records a new successful fetch time. Navigation disposes the timer.

## Verification

Every incremental change passed `npm run typecheck`, `npm run build` (including `check:design` token/contrast lint), JavaScript syntax checks, and a foreground `npm run test:browser` run scoped to Matches. Each browser run used its own disposable database directory and explicit test port; no test used `data/campusfind.db`.

The final browser run passed in Chromium and Firefox, English and Bengali, 375px and 1280px, light and dark mode, with reduced motion enabled. It recorded 16 screenshots and 16 axe scans with zero serious/critical violations, no horizontal overflow, and no browser errors. Checks cover stable order/counts, filtering without fetches, zero-result states, structured differences, missing/invalid/before/after/singular/plural timestamps, responsive connectors, absence of purple, exact privacy/translation affordance counts, 16:10 image sizing, equal claim/dismiss heights, and real refresh timestamps. Advancing the browser clock by two minutes updated relative time without fetching.

Full regression suite: `npm test` passed all 252 tests (0 failures, 0 skipped).

[Browser verification metrics](matches-polish-verification.json)

| Screenshot | Preview |
| --- | --- |
| English desktop / light | [1280px](screenshots/matches-polish/en-1280-light.png) |
| English mobile / light | [375px](screenshots/matches-polish/en-375-light.png) |
| Bengali desktop / dark | [1280px](screenshots/matches-polish/bn-1280-dark.png) |
| Bengali mobile / dark | [375px](screenshots/matches-polish/bn-375-dark.png) |

To rerun the focused checks, set distinct `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT`, and disposable `DATABASE_URL`; set `CAMPUSFIND_BROWSER_FOCUS=matches`, `CAMPUSFIND_MATCHES_PHASE=12`, and optionally `CAMPUSFIND_MATCHES_BROWSERS=all`, then run `npm run test:browser`. Configure screenshot/metrics output paths if preserving other verification artifacts.
