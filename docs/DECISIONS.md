# Decisions

- 2026-11-29: Use the existing `development` branch (verified by git). Preserve the untracked master prompt as the task specification.
- Add a bounded network recovery context using additive `network_*` tables in the existing libSQL database. Legacy campus APIs retain their contracts and data; the network screen links to them. This avoids rewriting working claim state and breaking clients while providing separate report/claim/custody/handover lifecycles.
- Demo sessions have a separate signed cookie/audience and scenario namespace. They cannot impersonate ordinary users or authorize legacy campus routes. Normal authentication supplies live network identities; organization membership is explicitly provisioned, never inferred from a staff role alone.
- `DEMO_MODE=true` is explicit and defaults off. Production detection includes NODE_ENV/ENV=production, Vercel, Render and remote DB detection. Requesting demo in production refuses startup before routes/seeding. No demo credentials may authenticate with demo off.
- Default network demo matching is deterministic lexical/structured scoring through the existing bilingual matcher. Image inference is unavailable, visibly disclosed; no private answer, location, or proof enters evidence. No dependency is added.
- Reset deletes only the chosen demo namespace, inside a transaction, and uses a fixed scenario clock and stable IDs. Live and campus rows remain untouched. Immutable event triggers reject direct event changes; reset uses namespace cascading deletion.

## Post-implementation review

- Public-photo comparison uses an existing Sharp dependency to build a deterministic 64-bit perceptual fingerprint of the already-sanitized public image. It is not semantic image-model inference; the image-labeled quality dataset is unavailable. Fixtures explicitly disclose photo reuse.
- Fixed demo verification quotas to include generation in demo-only budget keys. Reset/replay does not weaken live-account budgets. Attempt limits, cooldowns and quota failures are recorded without answers.
- Use active/completed handover uniqueness indexes, allowing an expired/cancelled attempt to be superseded without enabling a second physical return. Report state and claim approval are rechecked transactionally at completion.
- Matching includes exact/category/time and place-hierarchy retrieval. Immutable event IDs and sequence numbers provide deterministic merged ordering, even under a fixed demo clock.
- Network roles are `member` for normal users, or explicit `org_staff`/`org_admin` membership in `network_people` with `space='live'`. Provision organization membership through operator-controlled database administration after verifying authority. Registration and demo persona routes cannot grant live membership.
- Deferred features and deviations are recorded in `IMPLEMENTED_VS_SIMULATED.md`: semantic image inference, QR scanning/rendering, persistent email outbox/delivery, advanced organization analytics, OCR redaction, gated 3D and full historical-campus UI/data migration. Ordinary authorized handover is the delivered presentation path.

- Final verified checkpoint: 218-test integrated regression, 13 final recovery checks, production restart/handover and combined Firefox/manual-form checks passed. Mobile network entry uses the existing navigation row to preserve the campus layout. No new dependency or service was introduced.
# Beacon recovery decisions — 2026-11-29

- Keep `development` and the existing Hono/libSQL architecture. Preserve the baseline with a commit/tag and database copies; additive zone columns retain historical rows and unknown sublocations.
- Use native CSS/Web Animations, with no animation dependency. The sole runtime addition is Three.js, built locally into an explorer-only dynamic module. Axe is a development-only accessibility tool.
- Keep the independent campus application compatible while applying Beacon to the network product. No automatic migration of private or historical campus records.
- Bundle Bricolage Grotesque, Instrument Sans, JetBrains Mono and Bengali fallback locally, with source/license records. Contrast adjustments and theme tokens are documented in DESIGN_BRIEF.
- Verify the MRT Line 6 excerpt against the official DMTCL route map: https://dmtcl.gov.bd/pages/static-pages/6922ddb2933eb65569e15eb8 . Agargaon precedes Farmgate; intermediate stops are explicitly omitted in this schematic.
- Reports without a zone stay in an Unspecified area group. Historical sighting timestamps stay unknown instead of receiving invented dates.



## Mobile venue quality and loading stability — 2026-11-29

Batching alone reduced submission calls but missed the mobile FPS target. The accepted mobile tier therefore removes secondary furniture/window/sign details, disables antialiasing, caps DPR at 0.85 and hides unselected projected zone labels while preserving all 8 zones, realmarkers and the complete accessible list. A fresh mobile-mounted renderer is essential when measuring antialiasing; resizing a desktop-created context cannot change that flag. Actual profile measurements live in PERFORMANCE and browser-metrics, not inferred GPU claims.

The discovery layout now paints before session/timeline requests and reserves the initial main area. A constant-height local/demo strip avoids session-driven layout shifts. The initial requested hash is captured before early rendering, so direct reports/simulation links remain functional. No animation dependency was added.
