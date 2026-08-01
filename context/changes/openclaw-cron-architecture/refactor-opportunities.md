# Ranked refactoring opportunities

| Rank | Opportunity                                  | Learning | Risk | Reversibility | Decision              |
| ---: | -------------------------------------------- | -------: | ---: | ------------: | --------------------- |
|    1 | Pure Cron run-state transition model         |      5/5 |  3/5 |           5/5 | Implement             |
|    2 | Closed internal `DeliveryOutcome` union      |      5/5 |  4/5 |           4/5 | Design only           |
|    3 | Pure CronJob aggregate factory/specification |      4/5 |  2/5 |           5/5 | Future option         |
|    4 | Repository port around SQLite                |      4/5 |  5/5 |           3/5 | Reject for this slice |

## Selected: run-state transitions

Extract pure functions for the transitions:

```text
scheduled --reserve(at)--> queued
queued --activate(at)--> running
queued --restart--> scheduled
running --finish(result)--> terminal + scheduled/disabled/deleted
running --restart(ledger evidence)--> recovered terminal or interrupted
```

The functions operate on the current `CronJobState` projection and return explicit outcomes. Adapters remain responsible for SQLite transactions, locks, logging, events, task ledger and actual execution. No schema or protocol migration is required.

### Reversibility

1. Add characterization tests before changing production code.
2. Introduce one internal concept-named module.
3. Replace writers one transition at a time.
4. Run focused tests after each replacement.
5. Revert individual callers if a behavioral difference appears.

### Scope fence

Included: `at`, `every`, `cron`; queued, running, terminal and restart repair.

Excluded: on-exit, streams, trigger/script state, delivery internals, public schemas, database DDL and configuration.

## Why the alternatives are deferred

Delivery is high-value but is a recent high-churn idempotency boundary. CronJob construction is safer but does not directly address the distributed lifecycle writers. A storage port would add a large abstraction across already delicate rollback and migration semantics. The selected transition model gives the strongest DDD and test-design lesson for moderate risk.
