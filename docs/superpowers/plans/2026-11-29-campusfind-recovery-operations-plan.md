# CampusFind Recovery Operations and Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the eight approved CampusFind roadmap capabilities as tested vertical slices without weakening the existing Lost → Match → Claim → Approval → Handover workflow.

**Architecture:** Keep the existing Hono/TypeScript + Drizzle/libSQL backend and vanilla-JS SPA. Add small domain modules for authorization, public/private projections, notification events, custody transitions, audit events, jobs, evaluation validation, and image discovery; integrate them into existing routes through transactional helpers. Use a local durable job runner and deterministic local image provider by default, with optional production adapters behind configuration.

**Tech Stack:** TypeScript, Hono, Drizzle ORM, SQLite/libSQL, Node `node:test`, `tsx`, Sharp, vanilla JavaScript, Tailwind-generated CSS, Playwright/Firefox browser tests.

**Spec:** `docs/superpowers/specs/2026-11-29-campusfind-recovery-operations-design.md`

## Global Constraints

- No automatic claim approval, ownership vote, public comments, or ownership-probability/confidence UI.
- No mandatory external email, scheduler, vector database, or hosted vision API for development or CI.
- No exposure of private verification detail, original/private media, exact location, pickup codes, or internal audit metadata through public or ordinary student endpoints.
- No broad rewrite of the vanilla-JS frontend or replacement of the existing matching scorer.
- No invented real-campus measurements; report “dataset unavailable” when no real labeled dataset is configured.
- Existing additive migration style in `src/db/init.ts` remains the compatibility mechanism.
- Exact location is private; coarse zone is public.
- Reminders use a local durable job runner plus a production scheduler entrypoint.
- Image discovery defaults to local deterministic indexing and remains preview-only until independently evaluated.
- Staff demo users retain required current capabilities while new capability checks are introduced.
- Email remains optional and best-effort, while in-app events are durable.
- Real-campus data is external/configured, never committed as a fixture.
- Every task must preserve existing matching, claims, pickup-code, handover, mobile, and keyboard behavior.

## Review Focus

- Legacy databases with partially populated `locationDetail`: public responses must expose only coarse `zone`, and startup must not lose private data — pinned by Task 2 migration/projection tests.
- Repeated/concurrent domain events: one stable event key must create one notification, reminder, custody transition, or audit record — pinned by Tasks 3, 5, and 7 concurrency/idempotency tests.
- Staff versus student access to exact locations, custody, audit, evaluation, and private media — pinned by Tasks 2, 5, 6, 8, 9, and 10 capability tests.
- Invalid or stale custody transitions and claim/handover races: reject without partial writes or pickup-code bypass — pinned by Task 6 state-machine and transaction tests.
- Missing real datasets or unavailable image providers: show an explicit unavailable state and never fabricate metrics or alerts — pinned by Tasks 8, 9, and 10 evaluation/provider tests.

---

### Task 1: Add shared domain types, capability policy, and migration helpers

**Files:**
- Create: `src/domain/types.ts`
- Create: `src/domain/authorization.ts`
- Create: `src/domain/idempotency.ts`
- Create: `src/db/migrations.ts`
- Modify: `src/db/schema.ts:1-110`
- Modify: `src/db/init.ts:14-192`
- Modify: `src/services/auth.ts:20-59`
- Test: `tests/domain-policy.test.ts`
- Test: `tests/migration.test.ts`

**Interfaces:**
- Consumes: `User` records from `src/db/schema.ts`; authenticated request user from `src/services/auth.ts`.
- Produces:
  - `type Capability = "report.readPrivate" | "claim.review" | "custody.manage" | "audit.read" | "evaluation.manage" | "notification.manage"`
  - `function can(user: AuthenticatedUser | null, capability: Capability, context?: PolicyContext): boolean`
  - `function requireCapability(user: AuthenticatedUser | null, capability: Capability, context?: PolicyContext): void`
  - `function canonicalKey(parts: readonly string[]): string`
  - `function ensureSchemaVersion(db: Database): Promise<void>`

- [ ] **Step 1: Write failing policy tests**

```ts
test("students can read their own private report but not another user's exact location", () => {
  assert.equal(can(student("u1"), "report.readPrivate", { ownerId: "u1" }), true);
  assert.equal(can(student("u1"), "report.readPrivate", { ownerId: "u2" }), false);
});

test("staff keeps current operational capabilities", () => {
  const staffUser = staff("desk-1");
  assert.equal(can(staffUser, "claim.review"), true);
  assert.equal(can(staffUser, "custody.manage"), true);
  assert.equal(can(staffUser, "audit.read"), true);
});

test("canonical keys are stable for equivalent parts", () => {
  assert.equal(canonicalKey(["watchlist", "item-1", "u-1"]), "watchlist:item-1:u-1");
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/domain-policy.test.ts`
Expected: FAIL because the shared policy and key helpers do not exist.

- [ ] **Step 3: Implement policy and migration helpers**

Create the capability map with owner-aware report access and staff defaults. Add safe schema-version helpers that use the existing SQLite/libSQL connection and never silently swallow migration failures. Keep policy logic independent from Hono request objects so it can be reused by jobs and tests.

- [ ] **Step 4: Add additive schema primitives**

Add the shared future-facing columns/tables only where needed by later tasks, using `CREATE TABLE IF NOT EXISTS`, explicit indexes, and a schema marker. Do not remove legacy columns. Ensure startup calls the migration helper before serving requests.

- [ ] **Step 5: Run focused and migration tests**

Run: `node --import tsx --test tests/domain-policy.test.ts tests/migration.test.ts`
Expected: PASS, including fresh database initialization and a representative legacy database.

- [ ] **Step 6: Run typecheck**

Run: `npm run typecheck`
Expected: PASS.

---

### Task 2: Split public coarse location from private exact location

**Files:**
- Modify: `src/db/schema.ts:14-38`
- Modify: `src/db/init.ts:40-192`
- Modify: `src/routes/items.ts:1-451`
- Modify: `src/routes/claims.ts:1-315`
- Modify: `src/ai/matcher.ts:130-271`
- Modify: `src/ai/provider.ts:1-156`
- Modify: `public/index.html:350-430`
- Modify: `public/app.js:470-1300`
- Test: `tests/privacy-location.test.ts`
- Modify: `tests/items.test.ts`
- Modify: `tests/matcher.test.ts`

**Interfaces:**
- Consumes: `can()` and migration helpers from Task 1.
- Produces:
  - `function publicLocation(item: Item): { zone: string }`
  - `function privateLocation(item: Item): { zone: string; exact: string | null }`
  - `function publicItem(item: Item): PublicItem`
  - `function privateItem(item: Item, viewer: AuthenticatedUser): PrivateItem`
  - `function buildPublicMatchText(item: PublicItem): string`

- [ ] **Step 1: Write privacy regression tests**

```ts
test("public item projection excludes legacy and new exact location", async () => {
  const response = await api.get("/api/items/item-with-private-location");
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.item.locationDetail, undefined);
  assert.equal(body.item.privateLocationDetail, undefined);
  assert.equal(body.item.zone, "Library");
});

test("owner and authorized staff can read exact location", async () => {
  const owner = await api.as("student@diu.edu.bd").get("/api/items/item-with-private-location/private");
  const staff = await api.as("desk@diu.edu.bd").get("/api/items/item-with-private-location/private");
  assert.equal(owner.status, 200);
  assert.equal(staff.status, 200);
});
```

- [ ] **Step 2: Run privacy tests to verify failure**

Run: `node --import tsx --test tests/privacy-location.test.ts`
Expected: FAIL because public projections still expose `locationDetail`.

- [ ] **Step 3: Add migration-compatible location columns and backfill**

Add `publicZone`/`privateLocationDetail` or equivalent named fields, backfill existing `locationDetail` into the private field, preserve `zone` as coarse public data, and make the backfill idempotent. Record an embedding invalidation/version marker when location input changes.

- [ ] **Step 4: Update projections and private route**

Make all public item, match, notification, comparison, and feed projections use coarse location only. Add an authenticated private-location endpoint guarded by `report.readPrivate`. Do not return private location in ordinary activity or notification payloads.

- [ ] **Step 5: Update matching input and report form**

Use only coarse location in public matching/evidence text. Add separate report-form labels and privacy explanation for coarse zone versus exact detail. Existing reports remain editable without losing their private detail.

- [ ] **Step 6: Add migration and leakage coverage**

Test fresh and legacy databases, public item/feed/detail/match responses, notification text, embeddings input, student ownership, staff access, and unauthorized access. Assert exact-location strings are absent from public JSON and HTML.

- [ ] **Step 7: Run focused verification**

Run: `node --import tsx --test tests/privacy-location.test.ts tests/items.test.ts tests/matcher.test.ts`
Expected: PASS.

---

### Task 3: Build typed notification events, preferences, and deduplication

**Files:**
- Create: `src/services/notification-events.ts`
- Create: `src/routes/notifications.ts`
- Modify: `src/db/schema.ts:89-99`
- Modify: `src/db/init.ts:120-192`
- Modify: `src/routes/items.ts:348-451`
- Modify: `src/routes/claims.ts:56-315`
- Modify: `src/routes/auth.ts:141-170`
- Modify: `src/services/email.ts:1-45`
- Modify: `src/app.ts:90-95`
- Test: `tests/notification-events.test.ts`
- Modify: `tests/workflow.test.ts`
- Modify: `tests/email.test.ts`

**Interfaces:**
- Consumes: `canonicalKey()`, `can()`, public projections, existing notification table, email service.
- Produces:
  - `type NotificationEventType = "MATCH_SUGGESTION" | "CLAIM_CREATED" | "CLAIM_REVIEWED" | "PICKUP_READY" | "HANDOVER_COMPLETED" | "CUSTODY_UPDATED" | "REPORT_REMINDER" | "WATCHLIST_MATCH"`
  - `type NotificationEventInput = { recipientId: string; type: NotificationEventType; aggregateType: string; aggregateId: string; dedupeKey: string; payload: SafeNotificationPayload; requiredInApp?: boolean }`
  - `function emitNotificationEvent(db: Database, input: NotificationEventInput): Promise<NotificationEventResult>`
  - `function getNotificationPreferences(db: Database, userId: string): Promise<NotificationPreferences>`
  - `function updateNotificationPreferences(db: Database, userId: string, patch: NotificationPreferencePatch): Promise<NotificationPreferences>`
  - `function listNotifications(db: Database, userId: string): Promise<SafeNotification[]>`

- [ ] **Step 1: Write failing event tests**

```ts
test("same dedupe key creates one in-app notification", async () => {
  const first = await emitNotificationEvent(db, event("claim-1"));
  const second = await emitNotificationEvent(db, event("claim-1"));
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(await countNotifications(db, "student-1"), 1);
});

test("concurrent duplicate events converge to one record", async () => {
  await Promise.all([emitNotificationEvent(db, event("match-1")), emitNotificationEvent(db, event("match-1"))]);
  assert.equal(await countEvents(db, "match-1"), 1);
});
```

- [ ] **Step 2: Run focused tests to verify failure**

Run: `node --import tsx --test tests/notification-events.test.ts`
Expected: FAIL because typed events/preferences do not exist.

- [ ] **Step 3: Add notification tables and indexes**

Add preferences, event linkage, dedupe key, channel state, attempts, safe payload, and delivery timestamps. Use a unique constraint covering recipient and dedupe key. Preserve historical notification reads.

- [ ] **Step 4: Implement event emission and preference routes**

Implement transactional insertion with conflict handling. Keep mandatory in-app event types visible even when optional email is disabled. Add authenticated GET/PATCH routes for preferences and safe notification listing/read behavior.

- [ ] **Step 5: Migrate existing notification creation sites**

Replace direct inserts in item publication and claim lifecycle routes with `emitNotificationEvent()`. Preserve existing copy and browser behavior while storing structured safe payloads.

- [ ] **Step 6: Add email delivery state**

Keep email best-effort, but persist pending/sent/failed state and attempt counts. Do not send private proof, exact location, or pickup codes in generic event payloads.

- [ ] **Step 7: Run notification and existing workflow tests**

Run: `node --import tsx --test tests/notification-events.test.ts tests/workflow.test.ts tests/email.test.ts`
Expected: PASS with no duplicate notification regressions.

---

### Task 4: Implement saved searches and explicit report watchlists

**Files:**
- Create: `src/services/watchlists.ts`
- Create: `src/routes/watchlists.ts`
- Modify: `src/db/schema.ts`
- Modify: `src/db/init.ts`
- Modify: `src/routes/items.ts:108-148,348-451`
- Modify: `src/app.ts:90-95`
- Modify: `public/index.html:250-480`
- Modify: `public/app.js:418-1300`
- Test: `tests/watchlists.test.ts`
- Modify: `tests/browser-flow.cjs`

**Interfaces:**
- Consumes: public search semantics, notification events from Task 3, authenticated user.
- Produces:
  - `canonicalizeSavedSearch(input: SavedSearchInput): CanonicalSavedSearch`
  - `createSavedSearch(userId: string, input: SavedSearchInput): Promise<SavedSearch>`
  - `evaluateWatchersForReport(reportId: string): Promise<WatchEvaluationResult>`
  - `addWatchlistEntry(userId: string, itemId: string): Promise<WatchlistEntry>`

- [ ] **Step 1: Write failing API tests**

```ts
test("equivalent saved searches canonicalize to one active record", async () => {
  const a = await api.as("student-1").post("/api/watchlists/searches", { q: "blue bag", zone: " Library " });
  const b = await api.as("student-1").post("/api/watchlists/searches", { zone: "Library", q: "blue bag" });
  assert.equal(a.status, 201);
  assert.equal(b.status, 409);
});

test("new public report notifies an active watcher once", async () => {
  await addWatchlistEntry("student-1", "found-1");
  await publishReport("found-1");
  await publishReport("found-1");
  assert.equal(await countEvents("WATCHLIST_MATCH", "found-1", "student-1"), 1);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/watchlists.test.ts`
Expected: FAIL because tables/routes/evaluation do not exist.

- [ ] **Step 3: Add canonical saved-search and watchlist schema**

Store canonical JSON plus a hash, owner, active state, timestamps, and report/watchlist unique indexes. Validate only public query fields and reject private location fields.

- [ ] **Step 4: Implement authenticated CRUD routes**

Add list/create/update/pause/delete for saved searches and list/add/remove/pause for report watchlists. Enforce ownership and reject self-watch notification setup.

- [ ] **Step 5: Evaluate watchers on publication/update**

Run existing public search semantics against the changed report. Emit one `WATCHLIST_MATCH` event per watcher/search/report/version. Keep evaluation bounded to changed reports for request-time behavior; later jobs can reconcile missed events.

- [ ] **Step 6: Add My Activity UI**

Add saved-search/watchlist sections with pause/resume/delete/remove actions, loading/error states, and no new top-level nav item. Keep mobile layout and keyboard focus behavior.

- [ ] **Step 7: Verify API and browser flows**

Run: `node --import tsx --test tests/watchlists.test.ts`
Run: `npm run test:browser`
Expected: saved search creation, pause, deletion, watchlist add/remove, deduped notification, and existing flows pass.

---

### Task 5: Add append-only audit history

**Files:**
- Create: `src/services/audit-events.ts`
- Create: `src/routes/audit.ts`
- Modify: `src/db/schema.ts`
- Modify: `src/db/init.ts`
- Modify: `src/routes/items.ts`
- Modify: `src/routes/claims.ts`
- Modify: `src/routes/watchlists.ts`
- Modify: `src/routes/notifications.ts`
- Modify: `src/app.ts`
- Modify: `src/domain/authorization.ts`
- Test: `tests/audit-events.test.ts`

**Interfaces:**
- Consumes: capability policy, transaction handles, domain mutations.
- Produces:
  - `appendAuditEvent(tx: Transaction, input: AuditEventInput): Promise<void>`
  - `listAuditEvents(db: Database, filter: AuditFilter): Promise<AuditEvent[]>`
  - `redactAuditMetadata(metadata: unknown): SafeAuditMetadata`

- [ ] **Step 1: Write failing audit tests**

```ts
test("claim approval writes one safe audit event inside the mutation transaction", async () => {
  await approveClaim("claim-1", "staff-1");
  const events = await listAuditEvents(db, { aggregateId: "claim-1" });
  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, "CLAIM_APPROVED");
  assert.equal(JSON.stringify(events[0].metadata).includes("pickupCode"), false);
});

test("students cannot list staff audit history", async () => {
  const response = await api.as("student@diu.edu.bd").get("/api/staff/audit");
  assert.equal(response.status, 403);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/audit-events.test.ts`
Expected: FAIL because audit storage and route do not exist.

- [ ] **Step 3: Add audit schema and redaction**

Create append-only event storage with actor, aggregate, before/after state, safe metadata, timestamp, and correlation ID. Strip known secret keys and reject private locations/media/proof from metadata.

- [ ] **Step 4: Instrument existing mutations**

Add audit writes inside existing item, claim, notification preference, and watchlist transactions. Use a system actor for automated publication operations.

- [ ] **Step 5: Add staff-only paginated route**

Implement filters for event type, aggregate, actor, and date range. Guard with `audit.read`; return safe metadata only.

- [ ] **Step 6: Run audit and regression tests**

Run: `node --import tsx --test tests/audit-events.test.ts tests/workflow.test.ts tests/items.test.ts tests/watchlists.test.ts`
Expected: PASS with rollback tests proving failed business mutations do not leave audit records.

---

### Task 6: Implement verified custody desk queue

**Files:**
- Create: `src/services/custody.ts`
- Create: `src/routes/custody.ts`
- Modify: `src/db/schema.ts`
- Modify: `src/db/init.ts`
- Modify: `src/routes/items.ts`
- Modify: `src/routes/claims.ts`
- Modify: `src/routes/notifications.ts`
- Modify: `src/app.ts`
- Modify: `public/index.html`
- Modify: `public/app.js`
- Test: `tests/custody.test.ts`
- Modify: `tests/browser-flow.cjs`

**Interfaces:**
- Consumes: capability policy, audit events, notification events, claims and pickup-code verification.
- Produces:
  - `type CustodyState = "REPORTER_HELD" | "DESK_REQUESTED" | "DESK_RECEIVED" | "READY_FOR_PICKUP" | "RELEASED"`
  - `transitionCustody(input: { itemId: string; actorId: string; expectedVersion: number; nextState: CustodyState; deskLocation?: string; note?: string }): Promise<CustodyTransitionResult>`
  - `listCustodyQueue(filter: CustodyFilter): Promise<CustodyRecord[]>`

- [ ] **Step 1: Write failing state-machine tests**

```ts
test("finder requests intake and staff receives it", async () => {
  const requested = await transitionCustody({ itemId: "found-1", actorId: "finder-1", expectedVersion: 0, nextState: "DESK_REQUESTED" });
  assert.equal(requested.record.state, "DESK_REQUESTED");
  const received = await transitionCustody({ itemId: "found-1", actorId: "desk-1", expectedVersion: 1, nextState: "DESK_RECEIVED", deskLocation: "North desk" });
  assert.equal(received.record.state, "DESK_RECEIVED");
});

test("stale custody version is rejected without an event", async () => {
  await assert.rejects(() => transitionCustody({ itemId: "found-1", actorId: "desk-1", expectedVersion: 0, nextState: "DESK_RECEIVED" }));
  assert.equal(await countCustodyEvents("found-1"), 1);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/custody.test.ts`
Expected: FAIL because custody records/transitions do not exist.

- [ ] **Step 3: Add custody schema and compatibility initialization**

Create current records and append-only transitions. Initialize legacy `items.custody = DESK` as an unverified `DESK_REQUESTED` record only when safe, never as received custody.

- [ ] **Step 4: Implement transactional transition service**

Validate actor capability and allowed current→next state. Use optimistic version checks, write custody event/audit/notification in one transaction, and reject release unless claim/handover requirements are satisfied.

- [ ] **Step 5: Add finder and staff routes**

Finder: request/cancel intake where allowed. Staff: queue list, receive, assign, mark ready, release. Keep pickup-code verification in the existing claim flow and make custody release call the same handover guard.

- [ ] **Step 6: Add staff queue UI**

Add a staff-only Desk view within Activity with queue tabs, filters, item summary, current state, age, assignment, and action buttons. Add accessible confirmation/error states; do not show private proof to unauthorized viewers.

- [ ] **Step 7: Run custody, workflow, and browser tests**

Run: `node --import tsx --test tests/custody.test.ts tests/workflow.test.ts`
Run: `npm run test:browser`
Expected: custody state transitions, invalid transitions, handover coupling, staff permissions, desktop, and mobile flows pass.

---

### Task 7: Add durable jobs and lifecycle reminders

**Files:**
- Create: `src/services/jobs.ts`
- Create: `src/services/reminders.ts`
- Create: `scripts/process-jobs.ts`
- Modify: `package.json:6-21`
- Modify: `src/db/schema.ts`
- Modify: `src/db/init.ts`
- Modify: `src/services/notification-events.ts`
- Modify: `src/routes/items.ts`
- Modify: `src/routes/claims.ts`
- Modify: `src/routes/custody.ts`
- Test: `tests/jobs.test.ts`
- Test: `tests/reminders.test.ts`

**Interfaces:**
- Consumes: notification events/preferences, custody records, report/claim timestamps, injected clock.
- Produces:
  - `enqueueJob(input: JobInput): Promise<JobRecord>`
  - `processDueJobs(options: { now: Date; limit: number; dryRun?: boolean }): Promise<JobRunSummary>`
  - `evaluateReminderPolicy(policy: ReminderPolicy, subject: ReminderSubject, now: Date): ReminderDecision`

- [ ] **Step 1: Write failing worker tests**

```ts
test("processing the same reminder twice emits one notification", async () => {
  await seedStaleReport("report-1");
  const first = await processDueJobs({ now: at("2026-12-10T09:00:00Z"), limit: 20 });
  const second = await processDueJobs({ now: at("2026-12-10T09:05:00Z"), limit: 20 });
  assert.equal(first.succeeded, 1);
  assert.equal(second.succeeded, 0);
  assert.equal(await countEvents("REPORT_REMINDER", "report-1"), 1);
});

test("failed delivery is retried with an increasing attempt count", async () => {
  forceEmailFailure();
  await processDueJobs({ now: at("2026-12-10T09:00:00Z"), limit: 20 });
  const job = await getJob("reminder-report-1");
  assert.equal(job.attempts, 1);
  assert.equal(job.status, "RETRY");
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/jobs.test.ts tests/reminders.test.ts`
Expected: FAIL because job persistence and reminder handlers do not exist.

- [ ] **Step 3: Add durable job schema and CLI**

Create jobs with stable idempotency key, status, due time, attempts, backoff, lease, error, and completion timestamps. Add `jobs:process` to `package.json`; support `--dry-run` and a disposable database.

- [ ] **Step 4: Implement reminder policies**

Implement stale open report, pending claim, pickup expiry, aging custody, and watcher-match policies using the injected clock and configured intervals. Enqueue only when the policy window key has not already been handled.

- [ ] **Step 5: Implement worker claim/retry semantics**

Claim jobs transactionally, prevent two workers from processing one lease, emit notification events, record audit events, back off failures, and mark terminal failures without dropping the original subject state.

- [ ] **Step 6: Add scheduler entrypoint and UI state**

Expose a production scheduler-compatible endpoint/command that invokes the same processor. Surface reminder notifications through existing inbox/activity UI; do not add fake activity entries.

- [ ] **Step 7: Run worker and full backend tests**

Run: `node --import tsx --test tests/jobs.test.ts tests/reminders.test.ts tests/notification-events.test.ts tests/workflow.test.ts`
Run: `npm run jobs:process -- --dry-run`
Expected: PASS and dry-run exits successfully without mutations.

---

### Task 8: Add independent de-identified real-campus evaluation pipeline

**Files:**
- Create: `src/evaluation/dataset.ts`
- Create: `src/evaluation/splits.ts`
- Create: `src/evaluation/report.ts`
- Create: `scripts/evaluate-campus.ts`
- Modify: `scripts/eval-matching.ts`
- Modify: `package.json:6-21`
- Test: `tests/evaluation-dataset.test.ts`
- Modify: `tests/eval-metrics.test.ts`

**Interfaces:**
- Consumes: public report projection, optional external dataset path, text/image evaluator adapters.
- Produces:
  - `validateCampusDataset(input: unknown): DatasetValidationResult`
  - `createCaseSplit(rows: readonly CampusCaseRow[], seed: string): DatasetSplit`
  - `runCampusEvaluation(options: CampusEvaluationOptions): Promise<CampusEvaluationReport>`
  - `renderEvaluationReport(report: CampusEvaluationReport): string`

- [ ] **Step 1: Write failing validation tests**

```ts
test("dataset validator rejects private fields", () => {
  const result = validateCampusDataset({ rows: [{ id: "c1", exactLocation: "Room 4", reports: [] }] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(" "), /private|exactLocation/i);
});

test("missing configured real dataset is explicit", async () => {
  const report = await runCampusEvaluation({ datasetPath: "missing.json", provider: "lexical" });
  assert.equal(report.status, "DATASET_UNAVAILABLE");
  assert.equal(report.metrics, null);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/evaluation-dataset.test.ts`
Expected: FAIL because the de-identified schema and runner do not exist.

- [ ] **Step 3: Implement strict dataset validation**

Accept stable anonymized case IDs, public report projections, optional image hashes, adjudicated relationship labels, provenance, annotator count/agreement, and split assignment. Reject IDs, exact locations, private proof, pickup codes, raw private media, embeddings, labels used by the scorer, and unknown private keys.

- [ ] **Step 4: Implement deterministic physical-case splits**

Split by physical case before report rows, use a recorded seed, prevent translation/duplicate leakage, and emit input/schema hashes. Reuse existing evaluator metric vocabulary without changing existing synthetic fixture interpretation.

- [ ] **Step 5: Add CLI and report provenance**

Add `npm run evaluate:campus -- --dataset <path> --provider lexical|local-onnx|image`. Emit `DATASET_UNAVAILABLE` when absent, provider/model/data hashes, ranking/abstention/alert/image metrics, and no fabricated accuracy.

- [ ] **Step 6: Run evaluation tests and existing evaluator**

Run: `node --import tsx --test tests/evaluation-dataset.test.ts tests/eval-metrics.test.ts`
Run: `npm run evaluate:campus -- --dataset tests/fixtures/matching-eval.json --provider lexical`
Expected: existing synthetic metrics remain stable; invalid/private/missing datasets are handled explicitly.

---

### Task 9: Add local/default image discovery provider and preview integration

**Files:**
- Create: `src/ai/image-provider.ts`
- Create: `src/services/image-index.ts`
- Create: `src/routes/discovery.ts`
- Modify: `src/db/schema.ts`
- Modify: `src/db/init.ts`
- Modify: `src/services/media.ts:20-114`
- Modify: `src/routes/items.ts`
- Modify: `src/app.ts`
- Modify: `public/app.js`
- Modify: `public/index.html`
- Test: `tests/image-discovery.test.ts`
- Modify: `tests/browser-flow.cjs`

**Interfaces:**
- Consumes: public/authorized media derivatives, image job runner, text match results.
- Produces:
  - `interface ImageDiscoveryProvider { readonly id: string; readonly version: string; index(input: ImageInput): Promise<ImageIndexResult>; compare(query: ImageIndexResult, candidates: readonly ImageIndexResult[]): ImageSimilarity[] }`
  - `createLocalImageProvider(): ImageDiscoveryProvider`
  - `indexItemImage(itemId: string): Promise<ImageIndexStatus>`
  - `discoverByImage(queryItemId: string): Promise<ImageDiscoveryResult>`

- [ ] **Step 1: Write failing provider tests**

```ts
test("local provider is deterministic and never requires network access", async () => {
  const provider = createLocalImageProvider();
  const a = await provider.index({ bytes: fixtureImage("red-wallet.jpg"), visibility: "public" });
  const b = await provider.index({ bytes: fixtureImage("red-wallet.jpg"), visibility: "public" });
  assert.deepEqual(a.fingerprint, b.fingerprint);
});

test("private/original media is rejected by public discovery", async () => {
  await assert.rejects(() => discoverByImage("private-proof-item"), /public|authorized/i);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `node --import tsx --test tests/image-discovery.test.ts`
Expected: FAIL because the provider/index/schema do not exist.

- [ ] **Step 3: Implement deterministic local provider**

Use a deterministic local fingerprint/feature representation from normalized public derivatives, record provider/version/status, and make unavailable/error states explicit. Do not add a network dependency or fake semantic image understanding.

- [ ] **Step 4: Add image index persistence and asynchronous indexing**

Store item/image hash/provider/version/status/fingerprint metadata. Enqueue indexing after media processing; report failures without blocking report creation. Reindex when media or provider version changes.

- [ ] **Step 5: Add discovery endpoint and combined evidence**

Add authenticated discovery endpoint for eligible public/authorized images. Return separate image similarity evidence and combined ranking only as preview suggestions. Do not allow image-only results to create alerts or approve claims.

- [ ] **Step 6: Add UI preview**

Add a restrained image-discovery action to eligible match/report surfaces. Label image evidence explicitly, show unavailable/indexing states, and preserve human claim verification language.

- [ ] **Step 7: Run image tests and browser flow**

Run: `node --import tsx --test tests/image-discovery.test.ts tests/evaluation-dataset.test.ts`
Run: `npm run test:browser`
Expected: deterministic local behavior, explicit unavailable state, no private media leak, and existing workflows pass.

---

### Task 10: Integrate production adapters and complete end-to-end verification

**Files:**
- Create: `src/services/scheduler-adapter.ts`
- Create: `src/ai/hosted-image-provider.ts`
- Modify: `src/config.ts`
- Modify: `src/app.ts`
- Modify: `package.json:6-21`
- Modify: `.github/workflows/ci.yml:9-35`
- Modify: `docs/phase5-readiness.md`
- Modify: `docs/showcase.md`
- Test: `tests/production-integrations.test.ts`
- Modify: `tests/run.cjs`
- Modify: `tests/run-browser.cjs`

**Interfaces:**
- Consumes: local job processor and `ImageDiscoveryProvider` from Tasks 7 and 9.
- Produces:
  - `createSchedulerEntrypoint(): SchedulerEntrypoint`
  - `createConfiguredImageProvider(): ImageDiscoveryProvider`
  - production readiness checks for adapter configuration without requiring secrets in CI.

- [ ] **Step 1: Write adapter contract tests**

```ts
test("default configuration selects local adapters", () => {
  const config = loadConfig({ NODE_ENV: "test" });
  assert.equal(config.schedulerProvider, "local");
  assert.equal(config.imageProvider, "local");
});

test("hosted adapters fail closed when credentials are absent", () => {
  assert.throws(() => createConfiguredImageProvider({ IMAGE_PROVIDER: "hosted" }), /credential|configuration/i);
});
```

- [ ] **Step 2: Implement configuration-only adapters**

Add production scheduler and hosted-image adapter boundaries. They must be optional, fail closed when misconfigured, and never change route-level contracts or send private media without explicit policy configuration.

- [ ] **Step 3: Add CI smoke commands**

Run local job dry-run, synthetic evaluation, provider contract tests, and existing full test commands in CI without external credentials.

- [ ] **Step 4: Run complete verification**

Run:

```text
npm test
npm run typecheck
npm run build
npm run test:production
npm run test:browser
npm run test:browser:local
npm run jobs:process -- --dry-run
npm run evaluate:campus -- --dataset tests/fixtures/matching-eval.json --provider lexical
```

Expected: all commands pass; no private location/proof/code appears in public responses or browser bundles; local adapters are selected by default.

- [ ] **Step 5: Perform desktop/mobile visual verification**

Use the disposable browser lifecycle runner to capture `1440x900` and `390x844` views for Feed, My Activity, Report, Matches, Staff Desk, notifications/preferences, and private-location states. Fix overflow, focus, contrast, and empty/error states before closeout.

- [ ] **Step 6: Review final diff and status**

Run `git status`, `git diff --stat`, `git diff --check`, and inspect all changed files. Confirm no secrets, real-campus data, private fixture content, or generated artifacts are accidentally tracked.

---

## Self-review checklist

- [x] Spec coverage: all eight requested capabilities map to Tasks 2–9; migration, authorization, UI, and final adapters are covered by Tasks 1 and 10.
- [x] No task depends on an undefined later interface: Task 1 supplies policy/keys, Task 2 projections, Task 3 events, Task 5 audit, Task 6 custody, Task 7 jobs, Task 8 evaluation, and Task 9 image provider.
- [x] Every task has a failing-test step, implementation boundary, and verification command.
- [x] Public/private location, duplicate events, stale state, permission boundaries, missing datasets, and unavailable providers are explicitly tested.
- [x] No external credentials are required for default local/CI execution.
- [x] Existing workflow/browser/production verification remains a final gate.

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-11-29-campusfind-recovery-operations-plan.md`. Please review the plan. Does it capture what you want? If yes, choose an execution approach:

- **Subagent-driven:** a fresh implementation/review pass for each task, followed by whole-branch review. Most thorough; higher context cost.
- **Native:** I implement every task in this session, then run one final independent review. Faster and keeps the tightly coupled interfaces in one context.

I recommend **native execution** because the tasks share migration, notification, authorization, and frontend state, and a single implementation context reduces interface drift.
