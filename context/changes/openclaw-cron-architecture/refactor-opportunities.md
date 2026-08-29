---
date: 2026-08-01
researcher: Codex
git_commit: 1e83395d142ad69af466255eaaf481767a45927c
branch: architect/cron-domain-boundary
repository: openclaw/openclaw
topic: "Ranked refactoring opportunities in the OpenClaw Cron bounded context"
tags: [refactoring, research, cron, ddd, verified]
status: complete
last_updated: 2026-08-29
last_updated_by: Claude
last_updated_note: "Ranking claims verified with ast-grep against the frozen baseline"
verification_commit: 1e83395d142ad69af466255eaaf481767a45927c
---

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

## Structural claim verification (ast-grep)

Verified on 2026-08-29 with `ast-grep 0.45.1` against a worktree pinned to the frozen baseline
`1e83395d142`. Every ast-grep zero is cross-checked with a plain grep. The ranking table and the
intentionality verdicts above are left untouched; findings that bear on a candidate's position are
recorded here only.

| Claim behind the ranking                                                     | Verdict                 | Evidence                                                                                                                                                                                                                                                                                                                                                   | Method                                                                                                |
| ---------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Rank 1 — run-state transitions are spread across multiple procedural writers | confirmed and sharpened | 10 production modules, 36 mutation sites; see the writer table in `research.md`                                                                                                                                                                                                                                                                            | ast-grep `$X.queuedAtMs = $A`, `$X.runningAtMs = $A`, `delete $X.queuedAtMs`, `delete $X.runningAtMs` |
| Rank 1 — markers are never established through an object literal             | confirmed               | 0 matches for `{ $$$, queuedAtMs: $A, $$$ }`; grep hits are log payloads and parameter type annotations                                                                                                                                                                                                                                                    | ast-grep + grep                                                                                       |
| Rank 2 — a closed internal `DeliveryOutcome` union is the target             | refined                 | no type named `DeliveryOutcome` exists in `src/cron` at the baseline; the Cron delivery vocabulary is `CronDeliveryStatus` (`src/cron/run-log-types.ts:4`, `src/cron/task-run-history.ts:11`) with 28 production references. `OutboundPayloadDeliveryOutcome` does exist but lives in `src/infra/outbound/` (131 references), outside this bounded context | grep                                                                                                  |
| Rank 3 — a pure `CronJob` aggregate factory is worth extracting              | refined                 | exactly **1** production construction site, `src/cron/service/jobs.ts:180`; the other 63 matches are test files                                                                                                                                                                                                                                            | ast-grep `const $J: CronJob = $$$`                                                                    |
| Rank 4 — a repository port would sit on already delicate persistence         | confirmed               | **0** direct `better-sqlite3` imports anywhere in `src/cron`; persistence already funnels through three `store*` modules                                                                                                                                                                                                                                   | grep                                                                                                  |

### Notes for the planning stage

- **Rank 2 naming.** The report names a type that does not exist under that name inside Cron. Whoever
  picks this candidate up should first decide whether the target is `CronDeliveryStatus` inside the Cron
  context or the outbound `OutboundPayloadDeliveryOutcome` in `src/infra/outbound/`. These are different
  refactors with different blast radii. To decide at the planning stage.

- **Rank 3 is weaker than the ranking implies.** `CronJob` construction is already centralized in a
  single production function. A factory extraction would therefore mostly relocate existing code rather
  than remove duplication, which is consistent with the deferral recorded above but for a different
  reason than "does not address the distributed lifecycle writers". To decide at the planning stage.

- **Rank 4's rejection is well founded.** Cron never reaches the SQLite driver directly, so a port would
  be a new abstraction over an existing seam rather than a replacement for scattered raw access.
