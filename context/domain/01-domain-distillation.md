# Domain distillation: Cron automations

## Domain purpose

The Cron bounded context turns a durable automation specification into at-most-one admitted execution for a due schedule slot, then records an observable outcome and determines what happens next.

Its core value is not parsing cron expressions or invoking an agent. It is preserving trustworthy automation state across concurrent ticks, edits, crashes, retries and external side effects.

## Ubiquitous language

| Term                  | Meaning                                                                                |
| --------------------- | -------------------------------------------------------------------------------------- |
| Automation / Cron job | Durable specification plus mutable scheduling and execution state                      |
| Schedule slot         | A logical occurrence produced by an `at`, `every` or `cron` schedule                   |
| Due                   | A schedulable job whose next slot has arrived and has no active execution              |
| Reservation           | Durable claim written before admission or external side effects                        |
| Activation            | Durable queued-to-running transition written immediately before execution              |
| Execution outcome     | `ok`, `error` or `skipped`; independent of delivery                                    |
| Delivery outcome      | Whether output or failure notification reached its destination                         |
| Schedule ownership    | Whether the admitted run still owns the schedule after concurrent edits                |
| Recovery              | Startup interpretation of a persisted queued/running marker using task-ledger evidence |
| Terminal projection   | Last-run facts persisted on the job after finalization                                 |

## Bounded contexts

### Cron automation

Owns job invariants, due-slot selection, reservation, activation, outcome projection, retry/disable/delete policy and next-run calculation.

### Gateway

Owns transport authentication, caller scope, public protocol validation and composition of execution adapters. It is upstream of Cron but does not own the Cron lifecycle.

### Agent execution

Owns model/session/tool execution. It returns a result; it does not write Cron persistence directly.

### Delivery

Owns outbound routing, durable intent and ambiguity fencing. Delivery outcome is consumed by Cron as an external fact.

### Task ledger

Owns durable per-run history and recovery evidence. Cron uses it to decide whether an interrupted running marker already has a finalized outcome.

### State store

Owns SQLite transactions and revision visibility. It stores the Cron aggregate projection but does not decide valid lifecycle transitions.

## Core, supporting and generic subdomains

- Core: durable schedule admission and run lifecycle correctness.
- Supporting: job normalization, pacing, retry policy, failure alerts and catch-up.
- Generic/infrastructure: cron-expression calculation, SQLite, clocks, locks, logging, model execution and outbound transports.

## Domain events

- `CronJobAdded`
- `CronRunReserved`
- `CronRunActivated`
- `CronRunFinished`
- `CronRunInterrupted`
- `CronJobDisabled`
- `CronJobRemoved`
- `CronNextRunScheduled`

Only durable transitions may produce externally visible events. A failed transaction produces no committed event.

## Context map

```text
Gateway ACL ──validated command──▶ Cron Automation
Cron Automation ──execution request──▶ Agent / Command / Script / Heartbeat adapters
Agent execution ──execution result──▶ Cron Automation
Delivery ──delivery result──▶ Cron Automation
Cron Automation ──job projection──▶ SQLite State Store
Cron Automation ──run facts / recovery query──▶ Task Ledger
Cron Automation ──events──▶ Gateway and plugin consumers
```

The anti-corruption boundary is required where the closed internal lifecycle meets the legacy-compatible optional-field persistence projection.
