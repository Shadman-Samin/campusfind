# CampusFind agent notes

- Browser verification is one foreground call: `npm run test:browser` (lexical) or `npm run test:browser:local` (ONNX). The runner owns the disposable server lifecycle; do not launch `tests/serve-browser.ts` manually or keep it alive across tool calls.
- Parallel work must isolate state: set distinct `CAMPUSFIND_TEST_TMP`, `CAMPUSFIND_TEST_PORT`, and disposable `DATABASE_URL`. Never point at `data/campusfind.db` from a test.
- Preserve concurrent edits: change only files you own, and merge parallel work from isolated copies with a diff against the baseline.
- Keep source, tests, setup instructions and asset licenses in Git. Generated bundles, screenshots, reports, prompts, backups, local databases and secrets are ignored. The npm dev, demo, browser and build commands regenerate the 3D bundle.
- Demo accounts: `student@diu.edu.bd`, `finder@diu.edu.bd`, `desk@diu.edu.bd` (password `demo1234`). Public UI is served from `public/`; private proof and handover codes must never appear there.
