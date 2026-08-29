---
date: 2026-08-01T23:44:00+02:00
researcher: Codex
git_commit: 1e83395d142ad69af466255eaaf481767a45927c
branch: architect/cron-domain-boundary
repository: openclaw/openclaw
topic: "10xArchitect analysis of the OpenClaw Cron run lifecycle"
tags: [research, codebase, cron, scheduler, sqlite, ddd, verified]
status: complete
last_updated: 2026-08-29
last_updated_by: Claude
last_updated_note: "Structural claims verified with ast-grep against the frozen baseline"
---

# Research: OpenClaw Cron run lifecycle

**Date**: 2026-08-01T23:44:00+02:00
**Researcher**: Codex
**Git Commit**: `1e83395d142ad69af466255eaaf481767a45927c`
**Branch**: `architect/cron-domain-boundary`
**Repository**: `openclaw/openclaw`

## Research question

What bounded OpenClaw legacy flow provides a credible 10xArchitect exercise, and how can it be refactored safely without changing public behavior, persistence schema or delivery semantics?

## Summary

OpenClaw is calendar-young but legacy-grade through extreme scale and change velocity. Its Cron subsystem is a strong bounded context: a job crosses public Gateway ACLs, domain validation, SQLite transactions, timer admission, external execution/delivery adapters and task-history projection.

The selected opportunity is the implicit persisted run-state machine. `queuedAtMs`, `runningAtMs` and terminal fields are a compatibility projection whose valid transitions are distributed across several lifecycle owners. The safe target is a pure internal transition model for time-scheduled jobs. SQLite columns and public protocol remain unchanged.

## Detailed findings

### Repository and history

- 30,380 tracked files, 176 pnpm workspaces and 75,154 commits at the baseline.
- Cron contains 325 TypeScript files and 1,544 path-touching commits.
- July 2026 alone contains 226 (report: 224) Cron-touching commits.
- Recent changes repeatedly repaired duplicate runs, stale outcomes, restart recovery, SQLite truth and delivery ambiguity.

### Feature path

The path is `cron.add → Gateway ACL → CronService.add → CronJob construction → SQLite commit → timer reservation → running activation → adapter execution/delivery → outcome projection → task history`. Full details and references are in `feature-analysis.md`.

### Architecture insight

The current architecture already has strong transaction, adapter and plugin boundaries. The weak spot is not a missing repository layer; it is an aggregate lifecycle represented by parallel optional fields and updated by multiple procedural writers. A closed transition vocabulary makes the invariant visible and testable without adding a second runtime path.

### Test strategy

Characterize transitions at the service boundary before extraction. Then verify duplicate prevention, restart recovery, batch finalization, delivery-state persistence and task history. A fully live external delivery test is unnecessary because delivery internals are outside scope, but its adapter contract must remain unchanged.

## Code references

- `src/gateway/server-methods/cron.ts:610-723` — public add ACL and validation.
- `src/cron/service/ops-mutations.ts:198-310` — durable add owner.
- `src/cron/service/jobs.ts:119-242` — job construction and initial schedule.
- `src/cron/service/timer-scheduler.ts:221-232` — queued reservation.
- `src/cron/service/timer-scheduler.ts:453-476` — queued-to-running transition.
- `src/cron/service/timer-outcomes.ts:66-134` — terminal state projection.
- `src/cron/service/ops-lifecycle.ts:25-91` — restart repair.
- `src/cron/types.ts:360-430` — compatibility persistence shape.

Permanent baseline links use the frozen SHA, for example [CronJobState](https://github.com/openclaw/openclaw/blob/1e83395d142ad69af466255eaaf481767a45927c/src/cron/types.ts#L360) and [timer reservation](https://github.com/openclaw/openclaw/blob/1e83395d142ad69af466255eaaf481767a45927c/src/cron/service/timer-scheduler.ts#L221).

## Structural claim verification (ast-grep)

Verified on 2026-08-29 with `ast-grep 0.45.1` against a worktree pinned to the frozen baseline
`1e83395d142`, so every line number below is the position the report originally described and not a
post-refactor position. Every ast-grep zero is cross-checked with a plain grep.

| Claim                                                             | Verdict                 | Evidence                                                                                            | Method          |
| ----------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------- | --------------- |
| 30,380 tracked files                                              | confirmed               | `git ls-tree -r --name-only 1e83395d \| wc -l` = 30380                                              | git             |
| 176 pnpm workspaces                                               | confirmed               | 176 `package.json` files under the `pnpm-workspace.yaml` patterns                                   | glob            |
| 75,154 commits                                                    | confirmed               | `git rev-list --count 1e83395d` = 75154                                                             | git             |
| Cron contains 325 TypeScript files                                | confirmed               | `git ls-tree -r 1e83395d -- src/cron \| grep -c '\.ts$'` = 325                                      | git             |
| 1,544 Cron path-touching commits                                  | confirmed               | `git rev-list --count 1e83395d -- src/cron` = 1544                                                  | git             |
| 224 Cron-touching commits in July 2026                            | refined                 | 226 (report: 224) for `--since=2026-07-01 --until=2026-08-01`; author-date and committer-date agree | git             |
| Valid transitions are distributed across several lifecycle owners | confirmed and sharpened | 10 production modules, 36 mutation sites — see below                                                | ast-grep        |
| Run markers are never established through an object literal       | confirmed               | 0 matches for `{ $$$, queuedAtMs: $A, $$$ }` and `{ queuedAtMs: $A }`                               | ast-grep + grep |
| Eight `file:line` code references                                 | confirmed               | all eight resolve to the described construct at the baseline                                        | `sed -n`        |

### Marker writers at the baseline

Patterns: `$X.queuedAtMs = $A`, `$X.runningAtMs = $A`, `delete $X.queuedAtMs`, `delete $X.runningAtMs`.
Test files are excluded from the counts.

| Module                                    | assign `queuedAtMs` | assign `runningAtMs` | delete `queuedAtMs` | delete `runningAtMs` |
| ----------------------------------------- | ------------------: | -------------------: | ------------------: | -------------------: |
| `src/cron/service/timer-scheduler.ts`     |                   1 |                    2 |                   4 |                    1 |
| `src/cron/service/timer-catchup.ts`       |                   1 |                    2 |                   3 |                    1 |
| `src/cron/service/ops-run-preparation.ts` |                   1 |                    1 |                   3 |                    1 |
| `src/cron/service/timer-outcomes.ts`      |                   2 |                    2 |                   — |                    — |
| `src/cron/service/jobs-scheduling.ts`     |                   2 |                    2 |                   — |                    — |
| `src/cron/service/ops-mutations.ts`       |                   1 |                    1 |                   — |                    — |
| `src/cron/service/ops-lifecycle.ts`       |                   1 |                    — |                   — |                    — |
| `src/cron/service/startup-run-repair.ts`  |                   — |                    1 |                   — |                    — |
| `src/cron/service/run-admission.ts`       |                   — |                    — |                   1 |                    1 |
| `src/cron/public-job.ts`                  |                   — |                    — |                   1 |                    — |
| **Total**                                 |               **9** |               **11** |              **12** |                **4** |

Ten production modules touch the two markers across 36 sites. This is stronger than the original
wording: the writers are not merely "several", they span timer reservation, startup catch-up, manual
and stream run preparation, outcome projection, scheduling maintenance, durable add, restart repair,
process admission and the public projection.

`src/cron/public-job.ts` is the one entry that is not a lifecycle owner — `toPublicCronJob` strips
`queuedAtMs` from the outgoing copy, which is a projection concern rather than a transition.

### Correcting a false zero

The first attempt used the bare pattern `queuedAtMs: $A`, which returned 0. A plain grep found 3
`queuedAtMs:` and 7 `runningAtMs:` occurrences in production files, so the zero was a pattern artifact:
a bare `key: value` does not parse as an object property without surrounding context. Re-running with
`{ $$$, queuedAtMs: $A, $$$ }` also returns 0, and inspection of the grep hits shows they are log and
event payloads (`{ jobId: job.id, queuedAtMs: job.state.queuedAtMs }`) and function parameter type
annotations (`runningAtMs: number,`) — never state construction. The conclusion stands; the method
needed the correction.

### Effect on scope

Of the ten modules, the implemented refactor routes seven through the pure transition owner. The two
untouched writers, `ops-mutations.ts` and `ops-run-preparation.ts`, are exactly the manual and stream
preparation path recorded as intentional remaining debt in `implementation-evidence.md`, and
`public-job.ts` is a projection. The verification therefore matches the declared scope fence rather
than exposing an unnoticed gap.

## Historical context

This checkout did not contain earlier `context/changes` or `context/archive` artifacts. Git history is therefore the authoritative historical source. Relevant commits are recorded in `context/map/artifact-3-contributors.md`.

## Related research

- `context/map/repo-map.md`
- `feature-analysis.md`
- `technical-debt.md`
- `refactor-opportunities.md`

## Open questions

- Which exact existing service suite is the smallest home for the vertical characterization test?
- Can restart repair consume the same pure transition vocabulary without coupling it to task-ledger lookup?
- Does the implementation remain net-neutral or net-negative in production lines after removing duplicated field mutations?
