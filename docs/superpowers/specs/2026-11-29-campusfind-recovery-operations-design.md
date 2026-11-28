# CampusFind Recovery Operations and Discovery Design

**Date:** 2026-11-29  
**Status:** Draft for review  
**Scope:** Saved searches/watchlists, notification preferences and deduplication, desk custody, staff audit history, public/private location separation, lifecycle reminders, independent real-campus evaluation, and image-based discovery.

## 1. Intent and success criteria

CampusFind should help a student recover an item without exposing sensitive proof, exact locations, or pickup secrets. Staff should be able to operate a custody desk with traceable state changes. Automated matching, watchlists, reminders, and image discovery must produce ranked leads and actionable notifications, never ownership decisions.

Success means:

- Existing report, matching, claim, approval, pickup, handover, and notification workflows continue to pass their current tests.
- Every new feature has a usable API, UI entry point where appropriate, authorization checks, persistence, and regression coverage.
- Duplicate requests and retries do not create duplicate notifications, custody transitions, reminders, or audit events.
- Public responses contain coarse location only; exact location and proof remain private.
- Staff actions are attributable and append-only in the audit history.
- Reminder execution is safe to run repeatedly and works locally without external credentials.
- Real-campus evaluation accepts de-identified labeled data without requiring production data to be committed to the repository.
- Image discovery works through a local/default provider and can be extended by an optional hosted provider without changing product contracts.

## 2. Non-goals and constraints

- No automatic claim approval, ownership vote, public comments, or ownership-probability/confidence UI.
- No mandatory external email, scheduler, vector database, or hosted vision API for development or CI.
- No exposure of private verification detail, original/private media, exact location, pickup codes, or internal audit metadata through public or ordinary student endpoints.
- No broad rewrite of the vanilla-JS frontend or replacement of the existing matching scorer.
- No invented real-campus measurements. The evaluation pipeline must report when a real labeled dataset is absent.
- Existing additive migration style in `src/db/init.ts` remains the compatibility mechanism; migrations must be safe against legacy databases.

## 3. Dependency-ordered releases

### Release 0: domain, policy, and privacy foundation

Introduce shared policy helpers and the location boundary before adding staff operations or automation.

- Centralize capabilities such as `report.readPrivate`, `claim.review`, `custody.manage`, `audit.read`, and `evaluation.manage`.
- Keep `student` and `staff` roles, but scope staff actions through capabilities. Existing staff demo behavior remains allowed by default.
- Add public coarse location and private exact location fields while preserving legacy reads during migration.
- Public projection, search, notifications, match evidence, and embeddings use coarse location only.
- Private exact location is returned only to the owner, authorized staff, or an authorized claim context defined by policy.
- Existing `locationDetail` values are migrated into the private field and public output falls back to coarse `zone` until explicitly reviewed.
- Add privacy regression tests for API responses, notifications, match reasons, and image metadata.

### Release 1: notification events, preferences, and deduplication

Replace direct notification inserts with a typed event helper.

Data:

- `notification_preferences`: user, event type, in-app enabled, email enabled, frequency, timestamps.
- `notification_events`: recipient, event type, aggregate type/id, stable dedupe key, safe structured payload, created timestamp.
- Extend or replace `notifications` with event linkage, channel/status, delivery attempts, last error, and sent timestamp while retaining existing in-app history.

Behavior:

- Event types include `MATCH_SUGGESTION`, `CLAIM_CREATED`, `CLAIM_REVIEWED`, `PICKUP_READY`, `HANDOVER_COMPLETED`, `CUSTODY_UPDATED`, `REPORT_REMINDER`, and `WATCHLIST_MATCH`.
- A unique recipient + dedupe key prevents duplicate creation under retries or concurrent requests.
- Preferences suppress optional channels only; approval, rejection, pickup, and handover events remain visible in-app.
- Email remains best-effort locally, but delivery state is persisted and retryable through the job runner.
- Historical notification API responses continue to use safe reconstructed text and never expose stored private payloads.

### Release 2: saved searches and watchlists

Separate two concepts:

- Saved search: serialized public query/filter definition (`q`, type, category, zone, sort policy, optional time window), owned by a user, with active/paused state.
- Watchlist: explicit report IDs followed by a user, with active/paused state.

API:

- Authenticated list/create/update/delete/pause endpoints for saved searches.
- Authenticated list/add/remove/pause endpoints for watchlists.
- Stable validation and canonical serialization prevent equivalent queries from producing separate records.

Behavior:

- Newly published or updated public reports are evaluated against active saved searches and watchlists.
- Existing search semantics are reused; private fields are never searchable.
- A user receives at most one deduped `WATCHLIST_MATCH` event per saved-search/report combination and version.
- A report owner cannot watch their own report for notifications.
- The UI adds a focused “Saved searches” area under My Activity rather than a new top-level navigation overload.

### Release 3: custody desk queue

Add explicit custody records instead of overloading `items.custody`.

States:

`REPORTER_HELD -> DESK_REQUESTED -> DESK_RECEIVED -> READY_FOR_PICKUP -> RELEASED`

Data:

- `custody_records`: item, current state, desk location, assigned staff, received/released timestamps, version, created/updated timestamps.
- `custody_events`: append-only state transition, actor, previous/new state, safe note, timestamp, idempotency key.

Behavior:

- A finder can request desk intake for a FOUND report.
- Staff can receive, assign, mark ready, and release custody records.
- Every transition validates the current version/state and is transactional.
- Release is coupled to approved claim/handover rules; it cannot bypass pickup-code verification.
- Queue filters include awaiting intake, received, ready, assigned-to-me, and aging.
- Custody events create notification events and audit events.
- Existing `items.custody` is retained as compatibility input but no longer represents verified desk receipt.

### Release 4: staff audit/event history

Add an append-only `audit_events` table:

- actor user/system identity
- event type
- aggregate type/id
- previous state/new state
- safe structured metadata
- timestamp
- optional correlation/request ID

Audit is written in the same transaction as the business mutation for:

- report creation/edit/status changes
- private-data access by staff
- claim creation/review/approval/rejection
- pickup-code generation/renewal/verification
- custody transitions
- handover completion
- notification preference changes
- watchlist/saved-search changes
- reminder execution
- evaluation dataset import/export actions

Staff receive a paginated, filterable history view. Audit metadata excludes proof text, pickup codes, original media, private exact locations, and raw request bodies.

### Release 5: lifecycle reminders and local job runner

Use a durable `scheduled_jobs` or `reminder_deliveries` table with a unique policy/aggregate/window key.

Initial policies:

- open report has had no update for the configured stale interval
- pending claim needs review
- approved pickup is approaching expiry
- desk custody has aged without assignment or release
- saved search/watchlist has a new match

Execution:

- `npm run jobs:process` claims due jobs transactionally, executes idempotent handlers, records success/failure/attempts, and releases/backs off safely.
- A production scheduler entrypoint invokes the same command or authenticated endpoint; no scheduler is required for local tests.
- Reminder creation uses notification preferences and dedupe keys.
- Existing report/claim timestamps remain the source of truth; no fake activity is generated.
- Tests use injected clock/time windows and run the worker twice to prove idempotency.

### Release 6: independent real-campus evaluation

Add an evaluation package and CLI for de-identified data.

Input contract:

- stable anonymized case ID
- public report projection only
- optional image asset hash/reference, never private proof or identity
- adjudicated Lost/Found relationship labels
- label provenance, annotator count, agreement, and split assignment

Commands:

- validate a dataset and reject private fields
- create deterministic train/development/holdout splits by physical case
- run lexical, local-ONNX, and image-enabled evaluators
- emit provenance/data/model hashes and separate ranking, abstention, alert, and image metrics
- report “dataset unavailable” rather than fabricating real-campus results

The repository contains schema/fixtures and synthetic tests only. Real campus data stays outside Git and enters through an explicit path/configuration.

### Release 7: image-based discovery

Introduce an `ImageDiscoveryProvider` abstraction parallel to the text provider.

Local/default provider:

- deterministic local image fingerprint/feature implementation with no network or credentials
- persisted image index metadata and vector/fingerprint version
- explicit `unavailable` state when a supported local model is not installed

Optional hosted provider:

- adapter selected only by configuration
- no provider-specific API or credentials in core routes/tests
- private/original media never sent unless a configured privacy policy explicitly permits it

Behavior:

- asynchronous image indexing after media processing
- image-to-image candidate retrieval over public/authorized media only
- combined text/image ranking with separate evidence labels and no ownership confidence claim
- image results remain suggestions and require human claim verification
- reindex/version failures are visible to staff and do not block report creation

Evaluation must include image-enabled labeled cases before image ranking affects alerts. Until then image discovery is preview-only and cannot create automatic alerts.

## 4. Data flow and authorization

1. A report is created with public coarse location and private exact detail separated at write time.
2. Report publication creates text matches and enqueues watchlist/saved-search evaluation plus image indexing where applicable.
3. Domain mutations emit typed notification and audit events inside their transaction.
4. The local job runner claims due work and executes reminders, notification retries, and asynchronous indexing idempotently.
5. Public APIs use sanitized projections. Student APIs can access their own private data; staff capabilities govern operational/private access.
6. Match and image results expose score/evidence provenance, not ownership probability.
7. Claim approval and handover remain the only path to pickup-code release and returned status.

## 5. Migration and compatibility

- Extend `src/db/init.ts` with additive `CREATE TABLE IF NOT EXISTS`, columns, indexes, and safe backfills.
- Use a schema-version or migration marker so partially completed startup migrations are detectable.
- Backfill legacy `locationDetail` into private exact detail and use `zone` as public coarse location.
- Existing notifications remain readable; new typed events link to them where possible.
- Existing `items.custody` values map to initial custody state without claiming verified receipt.
- Existing text embeddings are invalidated/rebuilt when their input changes from public exact location to coarse location.
- Add fresh-database and representative legacy-database integration fixtures.
- Startup must fail safely rather than silently dropping or exposing data.

## 6. UI surfaces

Keep the existing vanilla-JS architecture and design language.

- My Activity: saved searches, watchlists, notification preferences, reminder status, claim/custody timeline.
- Staff Activity/Desk: queue tabs, filters, custody actions, private details gated by capability, audit history.
- Report form: clear public coarse location and private exact-location fields with privacy explanation.
- Feed/detail/matches: coarse location only; exact details appear only in authorized contexts.
- Match cards: separate text evidence, image evidence, and “why this surfaced”; no confidence language.
- Staff evaluation view: dataset validation/import status and metric reports without placing private data in public bundles.

## 7. Verification and acceptance tests

Unit/integration:

- migration from fresh and legacy databases
- public/private projection and location leakage checks
- capability matrix for student/staff/system actions
- notification preference filtering and duplicate/concurrent event creation
- watchlist/saved-search canonicalization and deduplication
- custody state machine, invalid transitions, optimistic version conflicts, and handover coupling
- append-only audit creation and redaction
- worker retry/backoff and double-run idempotency
- reminder window and timezone/clock behavior
- evaluation private-field rejection, deterministic splits, hashes, and no-dataset behavior
- local image provider determinism, unavailable state, reindexing, and no alert before evaluation

Browser:

- student creates/pauses/deletes saved search and watchlist
- student changes notification preferences and sees deduped in-app notifications
- finder requests desk intake
- staff receives/assigns/marks ready/releases an item
- staff reviews audit history
- public user sees coarse location only; authorized user sees private detail
- lifecycle reminder appears through the normal inbox/activity path
- image preview clearly labels image evidence and preserves claim verification
- existing full workflow, mobile layout, keyboard navigation, and pickup-code flow continue to pass

Operational:

- `npm test`
- `npm run typecheck`
- `npm run build`
- `npm run test:production`
- `npm run test:browser`
- `npm run test:browser:local`
- `npm run jobs:process -- --dry-run` and real disposable-database worker runs
- independent evaluation CLI against synthetic fixtures and an optional externally supplied de-identified dataset

## 8. Acceptance gates

A release is complete only when:

- its API, UI, persistence, authorization, and tests are implemented;
- retries and duplicate requests are safe;
- privacy projections are verified;
- existing workflows pass unchanged;
- browser behavior is verified at desktop and mobile sizes;
- no external credential is needed for default development/CI behavior;
- limitations are reported explicitly instead of hidden behind placeholder success states.

## 9. Open implementation defaults

The following defaults are fixed for implementation unless new evidence requires revision:

- reminders use a local durable job runner plus a production scheduler entrypoint;
- image discovery defaults to local deterministic indexing and remains preview-only until evaluated;
- staff demo users retain required current capabilities while new capability checks are introduced;
- exact location is private; coarse zone is public;
- email remains optional and best-effort, while in-app events are durable;
- real-campus data is external/configured, never committed as a fixture.
