# Anti-corruption layer: lifecycle projection

## Problem

The internal domain wants a closed lifecycle. Existing persistence and API surfaces use an open compatibility record with optional fields:

```text
queuedAtMs?: number
runningAtMs?: number
lastRunAtMs?: number
lastRunStatus?: ...
lastStatus?: ...   (deprecated alias)
delivery fields...
```

Changing that representation would expand the exercise into SQLite schema, migrations, Gateway protocol, UI and plugin compatibility. The boundary therefore translates and enforces rather than replacing the external shape.

## Boundary responsibilities

The lifecycle projection module must:

1. Read the optional-field record into one closed lifecycle.
2. Reject or explicitly classify impossible projections.
3. Apply valid transitions by mutating or returning the existing projection shape.
4. Preserve unrelated schedule, trigger, delivery and historical fields.
5. Produce closed reason codes that callers can log or test.
6. Remain pure: no SQLite, clock, lock, logging, events, task ledger or external calls.

## Translation rules

| Persisted projection            | Internal lifecycle                                         |
| ------------------------------- | ---------------------------------------------------------- |
| queued absent, running absent   | `idle`                                                     |
| finite queued, running absent   | `queued`                                                   |
| queued absent, finite running   | `running`                                                  |
| queued and running both present | invalid legacy projection; caller must repair deliberately |
| non-finite marker               | invalid projection; never admit execution from it          |

The startup adapter is allowed to repair legacy or crash residue because it owns recovery. Normal timer paths fail closed on invalid or stale transition preconditions.

## Ports and adapters

```text
                 pure domain boundary
        ┌────────────────────────────────┐
Timer ─▶│ reserve / activate / release   │─▶ CronJobState projection
Result ▶│ finish marker transition       │
Startup▶│ read + recovery transition     │
        └────────────────────────────────┘
                 ▲              │
                 │              ▼
          domain lifecycle   existing SQLite adapter
```

Existing adapters remain in place:

- `service/store.ts` owns transaction and rollback.
- `cron/store.ts` and `cron/store/*` own SQLite encoding.
- `timer-scheduler.ts` owns timers, locks, admission and execution orchestration.
- `ops-lifecycle.ts` owns task-ledger-assisted recovery.
- `timer-outcomes.ts` owns terminal facts, next-run, delete and disable policy.

## Branch-by-abstraction sequence

1. Characterize current marker mutations and restart behavior.
2. Add the pure projection module with no callers.
3. Route queued reservation through it.
4. Route queued-to-running activation and release through it.
5. Route terminal marker clearing through it.
6. Route startup queued repair through it; integrate running recovery only if evidence remains equivalent.
7. Remove duplicated direct marker mutations covered by the new owner.

At every step, the stored rows and public outputs remain byte/shape compatible. Reverting a caller restores the prior implementation without a data migration.

## Acceptance evidence

- Table-driven pure transition tests.
- Existing duplicate-timer, restart, outcome, batch, delivery-state and task-history tests remain green.
- `git diff --numstat` shows a justified, bounded production delta and removal of duplicated mutation logic.
- No changes under protocol schema, SQLite schema, configuration, delivery dispatch or plugin boundaries.
