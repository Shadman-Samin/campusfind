# Network showcase implementation plan

Date: 2026-11-29. Branch: `development`.

## Audit

The actual stack is Hono/TypeScript, Drizzle/libSQL, Sharp and a vanilla JavaScript frontend, with lexical, optional ONNX and optional hosted text embeddings. It is not Python/FastAPI/MySQL. Existing reports, bilingual matching, protected media, claims and encrypted pickup codes remain supported. Existing tests cover those flows. A git repository now exists despite the older AGENTS note; development is already checked out. The referenced interrupted task has no retrievable implementation content.

Missing: places, sightings, independent recovery state machines, scoped organizations, blind verification, persisted evidence, presenter/reset controls and merged event timeline. Google Fonts is an avoidable internet dependency. Initial sandbox tests fail in tsx's Windows profile lookup before executing app code; retry outside sandbox is running.

## Implementation sequence

1. Add an additive network recovery context in the same database and Hono app. Keep existing campus records/routes unchanged. Scope every network record and session to live or one demo scenario; demo sessions cannot access campus APIs. Persist separate reports, candidates, claims, custody, handovers, disputes, messages, notifications and immutable events. Use transactions and unique winning-claim constraints.
2. Reuse the public bilingual matcher, add configurable structured evidence and deterministic scenario scripts using ordinary endpoints. Blind verification hashes answers, limits attempts/cooldowns, and never sends answers in responses or event payloads.
3. Build a local-asset network UI with place discovery, Explorer, forms, evidence, inbox, organization operations and a presenter console. Preserve the existing campus interface via a clear link. Add light/dark and responsive layouts.
4. Verify Hero and variants, reset isolation, privacy, permission boundaries, competing claims, token expiry/reuse, production guards and browser layouts. Record actual results and screenshots.
5. Start an isolated development demo server and open Firefox for user acceptance.

## Hosting and dependencies

No new dependencies, database, framework or external service. Vercel uses durable managed libSQL and DB media; local SQLite files require a persistent disk for deployment. Background SMTP and large ONNX downloads are not reliable demo dependencies. Network demo matching uses deterministic public lexical evidence and explicitly discloses unavailable image/ONNX signals.

## Cut list

Do not build gated 3D until every MUST/SHOULD passes and a half-day budget exists. Do not claim real partnerships, field accuracy, automatic ownership, image-model inference or delivered email. OCR/image redaction and external email delivery are deferred and disclosed; existing upload sanitization remains. Preserve campus APIs/data and avoid destructive migrations.
