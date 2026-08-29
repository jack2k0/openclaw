# Feature analysis: scheduled Cron run lifecycle

## Feature overview

The representative behavior is an isolated `agentTurn` created through `cron.add`, automatically executed when due, delivered through an outbound channel, and recorded in job state and task history.

## End-to-end trace

1. CLI assembles schedule, target, payload and delivery, then calls `cron.add` (`src/cli/cron-cli/register.cron-add.ts:437-527`). Agent tools, plugins and Claws are sibling callers.
2. Gateway rejects malformed metadata, normalizes input, validates the protocol shape, applies caller scope and tool authority, checks timestamp and delivery, then calls the service (`src/gateway/server-methods/cron.ts:610-723`).
3. `CronService` delegates to the locked mutation owner (`src/cron/service.ts:24-34`, `src/cron/service.ts:108-110`).
4. `add` loads authoritative state, resolves identity, converges declarations or constructs a job, commits with rollback, arms the timer, and emits only after durability (`src/cron/service/ops-mutations.ts:198-310`).
5. `createJob` applies defaults and normalizes schedule, owner, payload and delivery; named validation policies reject unsupported combinations; it computes the first next run (`src/cron/service/jobs.ts:119-242`, `jobs-validation.ts:11-230`).
6. Persistence writes SQLite and publishes durable wake changes only after commit (`src/cron/service/store.ts:253-334`, `src/cron/store.ts:91-107`, `src/cron/store.ts:194-223`).
7. Timer admission reloads the authoritative store, finds due jobs, writes `queuedAtMs`, persists, then creates an in-process reservation (`src/cron/service/timer-scheduler.ts:137-232`).
8. Immediately before side effects, the scheduler revalidates the reservation and current job, transitions queued to running, persists, and only then invokes execution (`src/cron/service/timer-scheduler.ts:417-484`).
9. Execution routes to trigger, script, heartbeat, main-session or detached adapters without directly mutating the persisted job (`src/cron/service/timer-execution.ts:33-215`, `src/cron/service/timer-execution.ts:372-487`).
10. Isolated execution owns setup, model/session execution, delivery, persistence and cleanup (`src/cron/isolated-agent/run.ts:78-92`, `src/cron/isolated-agent/run.ts:203-370`).
11. Completed outcomes are finalized under the store lock. The current job is reloaded so an in-flight stale run cannot overwrite edits (`src/cron/service/timer-outcome-finalization.ts:36-170`, `src/cron/service/timer-outcomes.ts:41-134`).
12. Terminal projection clears active markers, writes execution and delivery results separately, applies one-shot/retry/next-run policy, and finalizes task history (`src/cron/service/timer-outcomes.ts:179-439`, `src/cron/service/timer-outcomes.ts:563-678`).
13. Startup repairs durable queued and running markers before missed-run catch-up (`src/cron/service/ops-lifecycle.ts:17-100`).

## Invariants observed

- Invalid target and payload combinations never enter the store.
- A run is durably queued before side effects and durably running before execution.
- Failed writes restore the live snapshot; emitted events describe committed state.
- A stale in-flight result cannot overwrite schedule or trigger edits.
- Execution success and delivery success are independent facts.
- A one-shot job is deleted only after successful execution.
- Direct delivery uses a stable durable intent and does not blindly retry an ambiguous send.
- Startup repair never treats a queued-but-unstarted reservation as completed work.

## Blast radius

Direct owners for the selected refactor:

- `src/cron/service/run-admission.ts`
- `src/cron/service/timer-scheduler.ts`
- `src/cron/service/timer-outcomes.ts`
- `src/cron/service/ops-lifecycle.ts`
- `src/cron/service/startup-run-repair.ts`

Downstream verification surfaces include service regression tests, restart catch-up, duplicate prevention, task history, Gateway events and plugin event consumers. Protocol schema, SQLite DDL, delivery dispatch and public configuration must not change.
