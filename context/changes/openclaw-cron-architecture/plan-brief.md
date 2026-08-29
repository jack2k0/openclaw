# Planning brief: OpenClaw Cron run lifecycle

## Decision

Implement a pure internal lifecycle model for the durable Cron execution markers while preserving the existing `CronJobState`, SQLite representation, protocol surface and runtime ordering.

The user delegated the planning choices. The selected defaults are:

- accept HIGH complexity because the code is concurrent, durable and recovery-sensitive;
- use a closed `idle | queued | running | invalid` projection rather than changing the persisted type;
- reject stale or impossible transitions before mutation;
- migrate one transition owner at a time, beginning with the automatic timer path;
- keep eligibility, locks, persistence, rollback, logging, events, task-ledger reconciliation and payload execution outside the pure module;
- make no schema, API, delivery, stream, on-exit, trigger or script changes;
- validate each slice with lifecycle unit tests and the frozen Cron regression suite, then run the complete Cron shard and repository checks.

## Complexity

**HIGH.** The production edit is small, but the lifecycle is distributed across durable reservation, process-local admission, activation, terminal projection and restart repair. A misplaced mutation can duplicate a side effect or strand a job. This is why the plan uses guard-first tests, exact timestamp matching and transaction-neutral call-site replacements.

## Target architecture

`CronJob` remains the aggregate root. A new pure module owns only the compatibility projection between two optional persisted fields and a closed lifecycle value:

```text
no markers       -> idle
queuedAtMs       -> queued(reservedAtMs)
runningAtMs      -> running(startedAtMs)
both markers     -> invalid
```

Transition functions mutate marker fields only when the expected source state matches. Their result is a discriminated union that makes applied, unchanged and rejected outcomes explicit. Callers still own durable commit and rollback.

## Scope and evidence

Included implementation paths are automatic timer reservation/activation/release, terminal marker clearing and startup queued/running repair for time schedules. Characterization tests cover valid transitions, stale reservation rejection, invalid dual-marker state and idempotent clearing. Existing integration tests prove persistence rollback, duplicate-run prevention, restart recovery, terminal persistence and task history remain unchanged.

Manual and stream entry points may reuse the same module only where doing so is mechanical and does not expand lifecycle policy. Otherwise they remain documented follow-up work.

## Risk controls

- Work from frozen baseline `1e83395d142ad69af466255eaaf481767a45927c` on `architect/cron-domain-boundary`.
- Use Node 24.15.0 and pnpm 11.15.1, not the unsupported host Node 26.
- Do not edit while Vitest is running.
- Do not touch security-owned `src/cron/stagger.ts` or `src/cron/service/jobs.ts`.
- Do not add migrations or edit protocol schemas.
- Preserve all existing transaction boundaries and persistence calls.
- Stop a migration step if its focused regression test changes observable behavior.

## Completion definition

The change is complete when the lifecycle module and callers pass their focused tests, the seven-file frozen baseline remains green, the complete Cron Vitest shard passes, repository type/lint/build checks pass in proportion to the change, and the Architect artifacts record the before/after boundary and verification evidence.
