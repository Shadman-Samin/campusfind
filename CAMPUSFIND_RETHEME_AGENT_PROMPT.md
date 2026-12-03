# CampusFind Retheme: Agent Prompt

You are re-skinning CampusFind (branch `development`). **Colours and theme names only.** No layout, spacing, type, copy, logic, routes, API or behaviour changes. If a change is not in the allow-list below, do not make it.

## 0. Why this works in one small diff

The whole UI is token-driven. `public/tokens.css` holds every colour in two blocks: `:root` (light) and `html[data-theme=dark]` (dark). `base.css`, `components.css`, `pages.css` and `explorer.css` already use `var(--…)` only. `scripts/check-design.mjs` **fails the build** if any of those four files contain a raw hex colour, so you cannot and must not add one there. Illustration art (`public/js/art.js`) uses `var(--art-*)` tokens, and the 3D venue reads `--surface`, `--surface-raised`, `--border`, `--found` and `--bg` through `getComputedStyle`, so both follow automatically.

## 1. The concept (this is the personality, so stick to it)

CampusFind is a **lost-property office**: claim tickets, luggage tags, a desk lamp left on for whoever comes in late. The old look was cosy stationery (cream paper + yellow). The new look is a **tidy, slightly cool, trustworthy front desk** where the *tag colour* is the one loud thing.

| Theme | New name | Feel |
|---|---|---|
| Light (`:root`) | **Claim Check** | Cool chalk-white counter, ink-teal text, the existing forest green stays as the brand, one vermilion "tag" accent |
| Dark (`data-theme=dark`) | **After Hours** | Ink-blue-black office with the lamp on: mint brand, amber lamp accent |

Rules of personality, in colour terms only:
- **Green = brand and "found / action that moves a report forward."** Light primary stays exactly `#164D3D`.
- **Accent = the luggage-tag string.** It appears in small doses only (the `--accent` and `--art-signal` slots). It is vermilion in Claim Check and lamp amber in After Hours. Never use it as a large fill.
- **Match = violet, and only match.** A match is the "ding" moment, so it gets its own hue that nothing else uses.
- Lost (brick-vermilion), Found (green), Sighting (harbour blue), Match (violet), Danger (raspberry) must be told apart at a glance even in greyscale. Do not move them toward each other.

Banned: gradients (the only one allowed is the existing skeleton shimmer), new neon/glow, purple outside Match, pure `#000`/`#FFF` page backgrounds, any token renamed or deleted, any token added without a reason you can name.

## 2. Files you may edit (allow-list)

1. `public/tokens.css`: **only the colour/shadow/overlay custom properties** inside the two theme blocks, plus the comment on line 1.
2. `public/favicon.svg`: swap the three hex fills (see §4).
3. Theme-name strings, **values only, keys unchanged**:
   - `public/js/strings.js`: `copyWarmPaper`, `copyNightPlatform`, `guideWarmPaperClearSignals`, `guideTheQuietCanvasForEveryScreen`, `guideSignalYellow`
   - `public/js/bn-strings-part1.js`: `copyWarmPaper`, `copyNightPlatform`
   - `public/js/strings-bn-rest.js`: `guideWarmPaperClearSignals`, `guideTheQuietCanvasForEveryScreen`, `guideSignalYellow`
4. Docs sentences that *name* the old themes (`grep -rIn -i "warm paper\|night platform\|signal yellow" *.md docs`). Edit only those sentences.

Everything else is read-only: the other CSS files, all JS logic, `index.html`, `theme-init.js` (storage key `campusfind-network-theme` and `data-theme` mechanics must not change), `explorer-scene.js`, `diu-campus.js`, `metro-station.js`, `diuCampus.html`, `metroStation.html`, fonts, tests, scripts. The venue lighting and the standalone campus/metro pages are daylight/dusk simulations, not the app theme. Leave them.

## 3. The exact palette

Replace values in `tokens.css`. These were pre-checked against the WCAG gate in `check-design.mjs`. Use them as given; if you change any, re-run the gate and keep every ratio at or above the minimum.

### Light: `:root` ("Claim Check")

```
--bg:#EDF2F0;--surface:#FBFDFC;--surface-raised:#E1E9E6;--border:#C5D2CD;--text:#12262B;--text-muted:#4D6166;
--primary:#164D3D;--primary-text:#FFFFFF;--lost:#A93A12;--found:#176443;--sighting:#1D5F8A;--match:#5B3FA3;--danger:#B0173F;--focus:#2F4FD0;
--control-border:#6D8087;--map-line:#A8BDB6;--map-water:#CFE3EA;--accent:#FF6A3D;--accent-ink:#2E0F05;
--lost-bg:#F8E3DA;--found-bg:#DDEEE4;--match-bg:#E7E1F5;--danger-bg:#F9E1E7;--sighting-bg:#DCEAF3;--returned-bg:#D3EADD;
--art-bg:#E3ECE8;--art-paper:#F6FAF8;--art-body:#B7CAC3;--art-detail:#6F8F87;--art-line:#1E4A3F;--art-signal:#FF6A3D;--art-shadow:#BCCFC8;
--shadow-1:0 4px 16px #12262B0D;--shadow-2:0 16px 48px #12262B26;--overlay:#0B1A1E80;
```

### Dark: `html[data-theme=dark]` ("After Hours")

```
--bg:#0D1418;--surface:#141E24;--surface-raised:#1C2A32;--border:#2F424C;--text:#E9F1EE;--text-muted:#A3B5B8;
--primary:#8FE3B0;--primary-text:#07251A;--lost:#FF9C7E;--found:#8FE3B0;--sighting:#8CC8F2;--match:#C5B3FF;--danger:#FF8FA6;--focus:#FFC857;
--control-border:#6F8791;--map-line:#3F5963;--map-water:#17303D;--accent:#FFB547;--accent-ink:#2B1B00;
--lost-bg:#3A241D;--found-bg:#18362A;--match-bg:#2C2548;--danger-bg:#40212B;--sighting-bg:#1A3144;--returned-bg:#1D4533;
--art-bg:#1B2A31;--art-paper:#CFE0DA;--art-body:#7E9AA0;--art-detail:#4F6E78;--art-line:#CFE3DC;--art-signal:#FFB547;--art-shadow:#0A1013;
--shadow-1:none;--shadow-2:0 16px 48px #00060866;--overlay:#04090CB3;
```

Do **not** touch the alias line (`--ink`, `--muted`, `--line`, `--tint`, `--warm`, `--shadow`), fonts, sizes, spacing, radii, motion, z-index, or the media-query block.

Pre-computed ratios (so you know what "passing" looks like): Light text on bg 13.9:1, primary-text on primary 9.7:1, lost on lost-bg 5.2:1, match on match-bg 6.1:1, accent-ink on accent 6.2:1. Dark text on bg 16.2:1, primary-text on primary 10.7:1, lost on lost-bg 7.1:1, accent-ink on accent 9.5:1.

## 4. Small non-token edits

- `favicon.svg`: `#164d3d` stays (tile); `#f7f5ed` becomes `#edf2f0` (pin outline); `#edd46a` becomes `#ff6a3d` (pin dot).
- `index.html` `<meta name="theme-color" content="#164d3d">` stays as is. Do not edit `index.html`.
- Line-1 comment of `tokens.css` becomes: `/* CampusFind: Claim Check by day, After Hours by night. */`
- Strings (EN):
  - `copyWarmPaper` → `Claim Check`
  - `copyNightPlatform` → `After Hours`
  - `guideWarmPaperClearSignals` → `Claim check. Clear signals.`
  - `guideTheQuietCanvasForEveryScreen` → keep wording; it's still true
  - `guideSignalYellow` → `Tag vermilion` (and keep its description line unchanged)
- Strings (BN): give natural Bangla equivalents for the three names above, keep the same tone, and **flag them in your final report as needing native-speaker review**. Do not invent anything beyond these keys.
- `styleguide.html` class names (`.paper`, `.green`, `.signal`) stay as they are. They are selectors, not labels.

## 5. Procedure (follow in order, do not skip)

1. `grep -rn "warm paper\|night platform\|signal yellow\|Warm paper" tests scripts` and confirm no test asserts the old names or old hex values. If one does, report it; do not edit tests.
2. Apply §3 and §4.
3. One foreground call each, in this order:
   - `npm run check:design` must report 0 raw colours, all contrast pairs passed, CSS ≤ 50 KB gzip.
   - `npm run typecheck`
   - `npm run test:browser` (the runner owns the server; follow `AGENTS.md`; use a disposable `DATABASE_URL`, never `data/campusfind.db`). axe contrast runs here and checks rendered compositions that the static gate cannot, such as text on `*-bg` chips.
4. Visual pass in **both themes × both languages (EN/BN)** on every hash route you can enumerate from `public/js/app.js` (at minimum: home/feed, report wizard, item detail, claim flow, `#inbox`, `#saved`, `#profile`, `#desk`, `#how`, the venue/explorer map, `/styleguide.html`). Screenshot at 390px and 1280px. Look specifically for:
   - chips (lost/found/sighting/match/returned) readable and distinguishable;
   - illustrated item art (`art.js`) still legible. If a shape disappears into its background in either theme, adjust **only** the `--art-*` tokens;
   - map lines/water legible, venue zone fills distinct;
   - focus ring visible on every control; toast (`--bg` on `--text`) legible;
   - the theme toggle and Profile → Theme `<select>` show the new names; saved preference still persists after reload.
5. If a single token must change to pass a check, change only that token, re-run all of step 3, and list it in the report.

## 6. Definition of done

- `git diff --stat` touches only the files in §2 (+ the regenerated `docs/design-metrics.json` from the gate, which is expected).
- No raw hex in `base.css`, `components.css`, `pages.css`, `explorer.css`.
- All three commands in §5.3 pass.
- No DOM, class, id, route, storage-key or API diff.
- Final report: the list of changed files, any token deviated from §3 and why, the Bangla strings flagged for review, and screenshots of light and dark home, item detail and styleguide.

## 7. If you are tempted to

- "improve" spacing, fonts, radii or shadows' shape → **no**; colour only.
- add gradients, glass, glow or a third theme → **no**.
- rename a token, class or string key → **no**; it breaks the build or the translations.
- recolour the 3D venue lighting or standalone campus/metro pages → **no**; out of scope.
- tidy anything unrelated you noticed → **no**; list it in the report instead.
