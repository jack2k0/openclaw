# Aggregate and invariant refactor

## Aggregate root

`CronJob` is the aggregate root. Its durable specification, schedule state and execution state must be changed under the existing canonical store lock and transaction.

The execution lifecycle is a closed internal value:

```ts
type CronRunLifecycle =
  | { kind: "idle" }
  | { kind: "queued"; reservedAtMs: number }
  | { kind: "running"; startedAtMs: number };
```

Terminal facts remain a separate last-outcome projection because a recurring job becomes idle with a next schedule after completion. Deleted jobs have no aggregate after commit.

## State machine

```text
Idle
  ├─ reserve(reservedAt) ─────────▶ Queued
  └─ manual force path ───────────▶ separately admitted by existing manual-run owner

Queued
  ├─ activate(startedAt) ─────────▶ Running
  ├─ release(reason) ─────────────▶ Idle
  └─ recoverAfterRestart ─────────▶ Idle (no execution outcome)

Running
  ├─ finish(outcome) ─────────────▶ Idle + terminal projection + next schedule
  ├─ finish(one-shot success) ────▶ Deleted
  ├─ finish(policy disable) ──────▶ Disabled/Idle
  └─ recover(ledger evidence) ────▶ finalized outcome or interrupted outcome
```

## Invariants

1. A job cannot be queued and running simultaneously.
2. Only an enabled, due, non-active job can be reserved by the automatic timer.
3. Reservation is durable before process-local admission and before side effects.
4. Activation requires the exact current reservation identity and persisted timestamp.
5. Activation clears queued state and persists running state atomically.
6. Execution starts only after activation commit.
7. Finishing clears queued/running state exactly once.
8. A stale run cannot mutate schedule-owned or trigger-owned fields after an edit.
9. Execution and delivery outcomes remain independent.
10. A one-shot is deleted only after successful execution and only if the admitted run still owns that policy.
11. A queued marker found at startup represents unstarted work and is released without fabricating a terminal outcome.
12. A running marker found at startup is reconciled against task-ledger evidence before retry or interruption handling.
13. Failed persistence restores both the job projection and durable wake-state view.
14. Events and notifications are published only after commit.

## Refactor shape

The new module owns transition decisions and compatibility projection mutations. Transaction orchestration stays in existing callers.

Candidate narrow API:

```ts
readCronRunLifecycle(state): CronRunLifecycle
reserveCronRunState(state, reservedAtMs): TransitionResult
activateCronRunState(state, reservation): TransitionResult
releaseQueuedCronRunState(state, reservation): TransitionResult
finishCronRunState(state, terminalFacts): TransitionResult
```

`TransitionResult` should be a discriminated union such as `applied`, `rejected` or `unchanged`, with a closed reason code. It must not expose logging, persistence or event concerns.

## Characterization matrix

| Starting projection                 | Command                 | Expected projection                                               |
| ----------------------------------- | ----------------------- | ----------------------------------------------------------------- |
| no markers                          | reserve at T1           | queued=T1, running absent                                         |
| queued=T1                           | activate exact T1 at T2 | queued absent, running=T2                                         |
| queued=T1                           | activate stale T0       | unchanged/rejected                                                |
| running=T2                          | finish                  | both markers absent, terminal facts set by existing outcome owner |
| queued=T1 at startup                | recover                 | both markers absent, no fabricated last outcome                   |
| running=T2 with final ledger row    | recover                 | both markers absent, finalized facts restored                     |
| running=T2 without final ledger row | recover                 | both markers absent, interrupted outcome recorded                 |

## Non-goals

- Do not make `CronJobState` a public discriminated union; that would break persistence and protocol compatibility.
- Do not alter SQLite DDL or add migrations.
- Do not combine delivery and execution results.
- Do not redesign manual, stream, on-exit, trigger or script lifecycles.
- Do not add a second scheduler or fallback path.
