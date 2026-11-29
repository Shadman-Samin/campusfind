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
