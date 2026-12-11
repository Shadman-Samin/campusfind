# CampusFind — examiner Q&A preparation

Responsibility tags are a proposed presentation split: SS = Shadman Samin; NJN = Nusrat Jahan Neha; JFM = Jannatul Ferdous Mim. Confirm actual historical contributions with the team. These answers describe current source and keep historical evidence distinct from fresh measurements in work/test_evidence.md. Current measured boundary: 261/263 unit checks passed, with two production SHOWCASE provisioning failures. Zones 8/8, static design 58/58, TypeScript/build and the separate local restart/handover gate passed. The full 3D browser gate timed out after 20 minutes. A separate Chromium/Firefox desktop/mobile subset completed 4/4 recovery flows and 28 axe scans with zero serious/critical violations, but seven Firefox font-preload warnings failed its strict warning gate. Browser acceptance is PARTIAL. Cached offline ONNX checks passed 37/37; they verify runtime integration, not neural accuracy.

1. **[SS] What problem does CampusFind solve?**
It helps people compare lost and found reports across English, Bangla and Banglish, then follows the lead through private ownership review and a recorded return. We have not measured campus-wide impact. Sources: README.md; explanation.md.

2. **[JFM] Why is the project called AI-based if the demo uses lexical matching?**
The campus matcher has a pluggable EmbeddingProvider interface for cloud embeddings or local ONNX, plus a deterministic cross-lingual lexical fallback. The default demo deliberately uses the fallback without downloads or keys. We identify which method actually scored a pair. Sources: src/ai/provider.ts; src/ai/matcher.ts; src/demo.ts.

3. **[JFM] How does matching work?**
The engine analyzes public title/description, rejects detected contradictions, and combines text evidence with zone, category and occurrence time. Optional valid embeddings supplement lexical concepts. It ranks leads; it cannot establish ownership. Sources: src/ai/banglish.ts; src/ai/matcher.ts.

4. **[JFM] What are the weights, and why these values?**
The base weights are 58% text, 18% zone, 14% category and 10% time. The implementation also has guards and distinctive-detail bonuses. They are engineering choices evaluated on small synthetic corpora, not learned or calibrated probabilities. Sources: src/ai/matcher.ts computeMatch; docs/phase34-readiness.md.

5. **[JFM] How does Banglish support work?**
Rules map English, Bengali and romanized terms into shared concepts, retain Bengali marks, and identify item kinds, colors, models and negation. Coverage is bounded by those rules and any configured provider. It is not a full Bengali interface. Sources: src/ai/banglish.ts; docs/IMPLEMENTED_VS_SIMULATED.md.

6. **[JFM] Is a score of 90 a 90% ownership probability?**
No. It is a ranking signal. Similar descriptions and false leads remain possible, which is why the interface uses qualitative lead bands and side-by-side public comparison before private human review. Sources: README.md; src/ai/matcher.ts; public/js/pages.js.

7. **[JFM] Do photos or private proof affect the campus matching score?**
No. The campus matcher uses public text and context. Photos and private proof are excluded. A separate compatibility network service has coarse photo fingerprints, but that is not this unified app's campus scorer. Sources: README.md; src/db/schema.ts matchColumns; docs/UI_ARCHITECTURE.md.

8. **[JFM] What accuracy can you claim?**
Only the labeled synthetic retrieval results in the current test evidence and cited repository documents. They are not field accuracy or the probability an item belongs to somebody. Quote numerator and denominator and name the dataset/provider; do not generalize. The frozen evaluation has one relevant candidate per positive query, so its fixed five-slot precision ceiling is 0.200. Sources: work/test_evidence.md; docs/showcase.md.

9. **[JFM] Why can Matches show a lead without an inbox alert?**
Publishing a suggestion and sending an alert have different requirements. An alert needs a sufficiently distinct top candidate with corroborating public text and a margin over the runner-up. Conservative alerts reduce interruptions but miss genuine pairs. Sources: README.md; src/ai/matcher.ts; docs/showcase.md.

10. **[NJN] Why must a claim link a lost and a found report?**
The claimant must own the LOST report and target a FOUND report. Linking both lets one approved handover resolve both records and prevents unrelated claims from silently closing reports. Sources: src/routes/claims.ts; src/db/schema.ts.

11. **[NJN] What prevents two people being approved for the same item?**
The claim routes use database write transactions and recheck state. Partial unique indexes enforce a single approved/completed winner for each found item and linked lost item. Concurrent conflicts return a safe error. Sources: src/routes/claims.ts; src/db/schema.ts; src/app.ts.

12. **[NJN] Who sees private proof?**
Authorized case participants and reviewers/staff through protected routes. Public report projections omit private details. The finder or desk compares proof with the private identifying information; the matcher does not make that decision. Sources: src/routes/items.ts sanitizePublicItem; src/routes/claims.ts; src/routes/ui-cases.ts.

13. **[NJN] How are pickup codes protected?**
They are generated with cryptographic randomness and stored as AES-256-GCM envelopes tied to the claim ID. Only the active approved claimant sees the digits. Finder/staff enters them at physical handover. Sources: src/services/pickup-code.ts; src/routes/claims.ts.

14. **[NJN] What if a pickup code is guessed, expired or reused?**
It expires after 24 hours and locks after five incorrect attempts. Finder/staff must explicitly renew it. Successful handover completes the claim, resolves both reports, and retires the active code. Sources: src/routes/claims.ts CODE_TTL/MAX_CODE_ATTEMPTS and completion route.

15. **[NJN] How are accounts authenticated?**
Passwords are bcrypt-hashed. Signed JWT sessions are carried in HttpOnly cookies and checked against the current database user. Production cookies are Secure and SameSite=Lax. Domain restrictions are not institutional identity verification. Sources: src/routes/auth.ts; src/services/auth.ts; docs/phase5-readiness.md.

16. **[NJN] Why Hono, TypeScript and libSQL?**
They provide a small typed HTTP backend and a Drizzle data layer that works with local SQLite or managed libSQL. The project already uses this stack and has Node/Vercel entry points. We have not established large-scale throughput. Sources: package.json; README.md; src/db/index.ts; api/hono.ts.

17. **[NJN] What does the production restart test prove?**
When it passes in fresh evidence, it proves the built local artifact can restart on the same disposable database/keys while preserving the tested sessions, media and pickup lifecycle. It does not prove cloud durability or hosted operations. Sources: tests/run-production.cjs; work/test_evidence.md; docs/phase5-readiness.md.

18. **[SS] Is the 3D explorer a surveyed map?**
No. It is an illustrative orientation model connected to the same reports and area IDs. Metro scenes share a template and unknown locations map broadly. The accessible area/report directory remains available if WebGL fails. Sources: docs/UI_ARCHITECTURE.md; docs/EXPLORER_IMPLEMENTATION.md.

19. **[SS] How do you avoid duplicate data across reports, places and recovery?**
The campus API remains the system of record. Read adapters map existing item IDs into the place catalogue instead of copying reports into a competing lifecycle. The historical network store remains separate. Sources: src/routes/ui.ts; docs/UI_ARCHITECTURE.md.

20. **[SS] What accessibility work is included?**
Native controls and dialogs, visible focus, labels, reduced motion, responsive layouts, local Bengali fonts and an area/report list fallback. Quote only fresh axe/keyboard/browser passes from test_evidence.md; automated checks do not prove all accessibility. Sources: docs/DESIGN_SYSTEM.md; public/base.css; work/test_evidence.md.

21. **[SS] Can a user edit a report after posting?**
The default window is three hours from creation, configurable by the operator. Editing requires an OPEN report with no linked claim, preserves report type, and reconciles matches on save. Existing pair dismissals are preserved where applicable. Sources: README.md; src/services/report-edit.ts; src/routes/items.ts.

22. **[SS] What is simulated in the demonstration?**
Accounts, item histories and circumstances are curated fixtures. The app writes real report/claim/handover records in a disposable database. The presenter guide only navigates; it cannot approve claims or complete pickup. Sources: src/demo.ts; src/db/showcase.ts; docs/IMPLEMENTED_VS_SIMULATED.md.

23. **[JFM] Are the seeded object images real photographs?**
No. Current src/db/photos/ATTRIBUTION.md says the bundled JPEGs are original CC0 object illustrations. Older licensed photographs are no longer bundled. The presentation reports this as an unmet brief requirement rather than replacing or mislabeling them. Sources: src/db/photos/ATTRIBUTION.md; LEGACY-PHOTOS.md; work/facts.md.

24. **[JFM] What are the biggest limitations and the next experiment?**
There is no independent student-authored accuracy/usability study; similar objects yield false leads; complete Bangla chrome, identity recovery and reliable external delivery remain future work. The next useful study is an independently labeled multilingual pilot with unseen objects and absent-item cases. Sources: docs/showcase.md; docs/UI_REDESIGN_REPORT.md.

25. **[NJN] What if the live demo fails?**
Use presentation/backup/demo.webm and the captured screenshots. Restart npm run demo only when a fresh story is required; each launch creates a separate database. Use two browser profiles and keep the student's proof/code private while the finder view is projected. Sources: docs/DEMO_SCRIPT.md; presentation/work/shots_manifest.md.
