# Technical debt and test gaps

## Primary debt: implicit run-state machine

`CronJobState` stores `queuedAtMs`, `runningAtMs` and terminal outcome fields as independent optional properties (`src/cron/types.ts:360-430`). The type permits impossible combinations, while valid transitions are enforced procedurally by multiple writers:

- reservation in `timer-scheduler.ts:221-232`,
- activation in `timer-scheduler.ts:453-476`,
- terminal projection in `timer-outcomes.ts:66-134`,
- restart repair in `ops-lifecycle.ts:25-91`,
- process-local admission identity in `run-admission.ts`.

This is not evidence of a current defect. It is a change-risk hotspot demonstrated by recent fixes for duplicate runs, stale results, interrupted work and scheduler truth. The improvement must centralize transition rules without changing the persisted record.

## Secondary debt

1. Delivery outcome travels as parallel optional fields across execution, delivery and persisted state. A closed internal outcome type would remove impossible combinations, but recent delivery churn makes it too risky for this slice.
2. `createJob` mixes defaults, canonicalization, authority, delivery, validation and initial schedule calculation. A pure aggregate factory is safe but has smaller payoff.
3. Cron service calls concrete SQLite helpers. A repository port would teach hexagonal architecture, but snapshot rollback, revision publication, doctor migrations and timers give it excessive blast radius.
4. Several regression test files are thousands of lines and retain grandfathered max-lines suppressions. Splitting tests is useful housekeeping but does not address the selected domain risk.

## Existing test evidence

- A real Gateway handler, real service, SQLite and manual main-session execution/history are covered (`src/gateway/server.cron.test.ts:1344-1384`).
- Isolated WebSocket add/run events exist, but the isolated runner is mocked (`src/gateway/server.cron.test.ts:1529-1585`).
- Automatic cadence and pause/resume are covered (`src/cron/service.every-jobs-fire.test.ts:78-177`).
- Same-process duplicate prevention and canonical store serialization are covered (`src/cron/service.prevents-duplicate-timers.test.ts:21-118`).
- Delivery status persistence and execution/delivery distinction are covered (`src/cron/service.persists-delivered-status.test.ts:97-160`, `:494-536`).
- Run history covers terminal outcomes, but execution is injected (`src/cron/task-run-history.test.ts:130-190`).

## Gaps

1. No one test spans public `cron.add` through real SQLite, automatic timer, isolated orchestration, outbound adapter, persisted status and task history. Existing tests cut the vertical path at mocks.
2. No table-driven test states the allowed queued/running/terminal/recovery transitions as one invariant set.
3. Separate-process contention and crash recovery are not covered by same-process locking tests. This remains a documented operational risk, not an implementation target.
4. Delivery dispatch tests and service persistence tests meet at a synthetic runner outcome; a future contract test should guard projection drift.

## Guard-first requirement

Before refactoring, add characterization tests for the current transition behavior. The refactor succeeds only if SQLite columns, public events, task history, one-shot policy and scheduling outcomes remain identical.
