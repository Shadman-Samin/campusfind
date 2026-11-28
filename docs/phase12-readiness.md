# Phase 1/2 Verification Report

Verified locally on Windows with Node.js 24.16.0 and Firefox at 1440x900 and 390x844. This report covers the workflow repairs and validation in Phases 1 and 2, not a complete production-security or matching-accuracy certification.

## Phase 1: Repairs

| Files | Changes |
| --- | --- |
| `src/services/media.ts` | Reject failed decoding, normalization, or masking; never substitute original bytes. Clean up partially written or rolled-back generated images. |
| `src/db/schema.ts`, `src/db/init.ts` | Add LOST-report linkage, code expiry/attempt fields, personal dismissal storage, and unique winning/active-claim indexes. Preserve legacy rows; backfill only unambiguous ownership-linked matches. Repair known completed legacy pairs atomically. |
| `src/routes/claims.ts` | Validate report ownership/types, use write transactions, prevent conflicting approvals, derive remaining claim state correctly, enforce code expiry/attempt limits, and atomically complete both reports with notifications. |
| `src/routes/items.ts` | Persist reports, matches, and notifications transactionally; clean up pre-commit media failures; make dismissal authenticated and user-specific; hide suggestions involving Returned reports. |
| `src/app.ts` | Return safe JSON errors and clear conflict responses without exposing SQL parameters. |
| `public/app.js`, `public/index.html` | Carry/select the correct LOST report; distinguish Pending, Approved/Awaiting Pickup, Rejected, and Completed; support code renewal; clear stale private data on account changes; retain hash navigation and improve affected mobile controls. |
| `package.json`, `package-lock.json` | Add test commands and align the existing Sharp dependency with Transformers. Both now resolve to Sharp 0.35.5; minimum Node version is 20.9. No new application dependency was introduced. |

Pickup codes use cryptographic randomness, expire after 24 hours, and lock after five incorrect attempts. Renewal is an explicit finder/staff action. Repeated approval preserves the current code; repeated completed handover does not repeat mutations or notifications. Human verification remains required.

An integration-only native-library conflict was reproduced: local ONNX loaded a newer Sharp/libvips version while the app loaded Sharp 0.33.5, breaking otherwise valid image conversion. Aligning the existing dependency fixed the failure without disabling ONNX or weakening fail-closed processing.

### Migration and Existing Data

The local database was backed up to `E:/Temp_User/opencode/campusfind-before-phase12-1795584999958.db` before changes. The additive migration was applied only to `data/campusfind.db`.

After migration: 3 users, 8 reports, 2 matches, 0 claims, and 0 personal dismissals. Full row comparisons confirmed existing users, reports, matches, and notifications were unchanged.

Migration adds nullable legacy linkage/expiry fields and a default attempt count rather than rebuilding or dropping tables. Conflicting existing approvals abort migration instead of selecting a winner. Ambiguous legacy links remain unset and require explicit selection. Historical global dismissal flags remain stored, but new visibility uses personal dismissals because the old flags have no user attribution.

## Phase 2: Verification

| Check | Result |
| --- | --- |
| `npm test` | 46 passed, 0 failed: 24 media checks, 5 migration checks, 17 API/workflow checks. |
| `npm run test:local` | 1 passed, 0 failed: genuine normalized, finite, non-zero 384-dimensional embedding plus successful Sharp masking in the same process. |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed. |
| `npm run test:browser` | Passed: complete and rejection/dismissal workflows at desktop and mobile sizes, with disposable lexical-provider server. |
| `npm run test:browser:local` | Passed: the same four browser scenarios with a disposable local ONNX server. |
| Firefox desktop/mobile | Complete UI workflow and rejection/personal-dismissal scenarios passed at both sizes, using isolated user contexts. |
| Configured local ONNX browser run | Passed with real uploads. The initial controlled run stored valid 384-dimensional embeddings for all 16 reports, not merely a successful health label. |

Backend tests use a disposable libSQL file database and actual Hono requests/cookies. They cover simultaneous approvals, database uniqueness, conflicting report associations, duplicate submissions/retries, wrong/expired/locked codes, explicit renewal, rejection state, completed-report filtering, authorized private proof access, and notifications for both users. Injected database failures verify atomic rollback and media cleanup; their expected error logs are not unhandled application failures.

Browser checks cover publishing both report types through forms, match-origin preselection, direct Feed claim selection, proof submission, human approval/rejection, wrong and correct pickup codes, both reports Returned, notification delivery, per-user dismissal/Undo, account cleanup, and refresh during persisted workflow stages. No browser console or unhandled JavaScript errors occurred in the tested paths. Screenshots were captured and inspected; the mobile approval badge was adjusted to avoid compressing the code content.

The test runner removes disposable fixtures after worker exit so native database/compiler handles do not cause Windows cleanup failures. Browser commands manage the server lifecycle in one foreground invocation and reuse the existing external Playwright installation; Playwright was not added to application dependencies. Runtime fixture databases were removed after verification; screenshots/logs are retained as test evidence.

## Two-User Demo

1. Use a normal Firefox window for `finder@diu.edu.bd` and a private window for `student@diu.edu.bd`. Both demo passwords are `demo1234`; ordinary tabs share one login.
2. Finder publishes a FOUND wallet with a public description and a dummy private identifying note.
3. Student publishes the corresponding LOST report. Use the same category/zone and accurate public descriptions.
4. Student opens the suggested FOUND item and submits the identifying proof. From Feed, select the corresponding owned LOST report explicitly.
5. Finder opens My Activity, compares the submitted proof with the private note, and approves.
6. Student opens My Activity to retrieve the six-digit pickup code. Finder tries one deliberately incorrect code, then the correct code.
7. Confirm both reports show Returned, the claim shows Completed, the spent code is hidden, the associated suggestions are inactive, and both users have a completion notification.

For a rejection example, use a fresh pair and reject a separate claim. It must show Rejected, not completed handover. Use dummy identifiers/images only. Email delivery is optional and depends on `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS`; in-app delivery is the verified demonstration path.

## Remaining Scope

- Phase 3: labeled evaluation, Precision@5/Recall@5, false-positive measurement, contradictory colors/descriptions, negation, and broader Bangla/Banglish reliability. Scoring weights remain 58/18/14/10; scores are not probabilities and photos are not matching inputs.
- Phase 4: the full showcase dataset and broader presentation/loading/empty-state polish. Necessary workflow/status/mobile fixes are complete, but this was not a visual redesign.
- At the Phase 1/2 checkpoint, Phase 5 was pending and npm reported 4 affected packages (2 high). See the later [Phase 5 verification and release runbook](phase5-readiness.md) for the implemented controls and current audit result.
- Sharp import failure is handled by the same fail-closed catch, but missing-native-module import was not separately fault-injected. Cleanup is best-effort if the operating system refuses deletion; process-crash recovery was not tested.
- No remote deployment or production data overwrite was performed.
