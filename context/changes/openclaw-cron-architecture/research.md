---
date: 2026-08-01T23:44:00+02:00
researcher: Codex
git_commit: 1e83395d142ad69af466255eaaf481767a45927c
branch: architect/cron-domain-boundary
repository: openclaw/openclaw
topic: "10xArchitect analysis of the OpenClaw Cron run lifecycle"
tags: [research, codebase, cron, scheduler, sqlite, ddd]
status: complete
last_updated: 2026-08-01
last_updated_by: Codex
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
- July 2026 alone contains 224 Cron-touching commits.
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
