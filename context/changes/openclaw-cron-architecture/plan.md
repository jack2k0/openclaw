# Implementation plan: OpenClaw Cron run lifecycle

## Objective

Separate the durable Cron run-state decisions from scheduler infrastructure by introducing a pure, closed lifecycle model and routing the bounded automatic execution flow through it without changing public behavior, storage or APIs.

## Constraints

- Preserve the persisted `CronJobState` fields `queuedAtMs` and `runningAtMs`.
- Preserve existing lock, reload, snapshot, commit, rollback and event ordering.
- Keep due-job eligibility and process-local reservation identity in their current modules.
- Make no SQLite DDL, public schema, delivery, stream, on-exit, trigger or script changes.
- Avoid security-owned Cron files and unrelated high-churn execution adapters.
- Use the exact supported Node/pnpm toolchain described in `verification-baseline.md`.

## Phase 1: Characterize the lifecycle boundary

Add `src/cron/service/run-lifecycle.ts` as a pure module over a minimal marker-state structural type. Model `idle`, `queued`, `running` and persisted-invalid dual-marker projections. Expose narrow transition functions for reserve, exact activation and marker clearing with a closed result union.

Add colocated unit tests before migrating callers. Cover:

- reading every supported projection and detecting both markers as invalid;
- reserving only from idle;
- activating only the exact queued timestamp;
- rejecting stale and impossible transitions without mutation;
- clearing queued or running markers idempotently;
- preserving every unrelated state field.

Success criteria: focused lifecycle tests pass, the module has no infrastructure imports, and production behavior is unchanged because no caller uses it yet.

## Phase 2: Migrate automatic reservation and activation

Replace direct marker writes in the regular timer scheduler and startup catch-up scheduler with the pure lifecycle commands. Keep all existing eligibility probes, reservation identities, store snapshots and persistence calls in place. Treat a rejected transition as an unavailable candidate rather than creating a fallback path.

Where execution snapshots require a running marker, use the same transition vocabulary or a projection helper without moving execution policy into the model. Preserve the exact ordering:

1. reserve marker;
2. persist;
3. create process-local reservation;
4. revalidate after admission;
5. activate marker and clear prior error;
6. persist;
7. update local reservation marker;
8. execute.

Success criteria: automatic timer and restart-catch-up regression tests pass; duplicate prevention and rollback behavior remain unchanged; no direct reserve/activate pair remains in those two callers.

## Phase 3: Migrate release, completion and startup repair

Route lifecycle-only marker cleanup through the model in reservation release, terminal outcome projection and startup recovery. Keep terminal facts, schedule advancement, delivery facts, task-ledger lookup and interrupted-run policy in their existing owners.

Use exact-marker clearing when a process-local reservation owns cleanup. Use unconditional active-marker clearing only in terminal and startup-recovery paths that already own the durable row. Preserve the distinction that startup queued recovery creates no terminal outcome while startup running recovery consults ledger evidence first.

Success criteria: terminal persistence, restart recovery, task history and batch finalization regression tests pass; invalid dual-marker projections are never silently interpreted as a normal active run; no public state shape changes.

## Phase 4: Verify and package Architect evidence

Run the lifecycle unit tests, the frozen seven-file characterization suite and the complete Cron Vitest shard. Run formatting/type/lint/build checks appropriate to the touched TypeScript and documentation, plus `git diff --check` and a scope audit.

Update the verification evidence with exact commands, results and any repository-wide issue proven unrelated to this change. Record the final before/after dependency direction, invariants enforced by the model, remaining intentional debt and suggested screenshots. Review the implementation against this plan for drift and architectural fitness.

Success criteria: all in-scope automated gates pass, excluded files and schemas are untouched, documentation matches the implemented API, and the change status reflects the completed implementation.

## Verification commands

All Node/pnpm commands use:

```sh
npm exec --yes --package=node@24.15.0 --package=pnpm@11.15.1 -- <command>
```

Focused lifecycle test:

```sh
node scripts/run-vitest.mjs run --config test/vitest/vitest.cron.config.ts src/cron/service/run-lifecycle.test.ts
```

Frozen characterization suite:

```sh
node scripts/run-vitest.mjs run --config test/vitest/vitest.cron.config.ts src/cron/service.prevents-duplicate-timers.test.ts src/cron/service.restart-catchup.test.ts src/cron/service/ops.regression.test.ts src/cron/service/timer.regression.test.ts src/cron/service/timer.batch-finalization.test.ts src/cron/service.persists-delivered-status.test.ts src/cron/task-run-history.test.ts
```

Complete Cron shard:

```sh
node scripts/run-vitest.mjs run --config test/vitest/vitest.cron.config.ts
```

Repository checks are selected from `pnpm check`, `pnpm lint` and `pnpm build` after inspecting their scripts; documentation checks include `git diff --check` and a changed-file scope audit.

## Rollback strategy

Each phase is reversible independently. Remove caller imports and restore the previous direct marker assignments while retaining the characterization tests. No database or protocol rollback exists because neither is changed.

## References

- `context/changes/openclaw-cron-architecture/research.md`
- `context/changes/openclaw-cron-architecture/technical-debt.md`
- `context/changes/openclaw-cron-architecture/refactor-opportunities.md`
- `context/changes/openclaw-cron-architecture/verification-baseline.md`
- `context/domain/01-domain-distillation.md`
- `context/domain/02-invariant-aggregate-refactor.md`
- `context/domain/03-anti-corruption-layer.md`
- Frozen baseline `1e83395d142ad69af466255eaaf481767a45927c`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Characterize the lifecycle boundary

#### Automated

- [x] 1.1 Add the pure lifecycle model and closed transition results — 73a554a6cde
- [x] 1.2 Add and pass marker-state characterization tests — 73a554a6cde

### Phase 2: Migrate automatic reservation and activation

#### Automated

- [x] 2.1 Route regular timer reservation and activation through the lifecycle model — 14f2cf1dcb5
- [x] 2.2 Route startup catch-up reservation and activation through the lifecycle model — 14f2cf1dcb5
- [x] 2.3 Pass automatic scheduling and duplicate-prevention regressions — 14f2cf1dcb5

### Phase 3: Migrate release, completion and startup repair

#### Automated

- [x] 3.1 Route owned reservation cleanup through lifecycle transitions — aea1472ae4c
- [x] 3.2 Route terminal and restart marker cleanup through lifecycle transitions — aea1472ae4c
- [x] 3.3 Pass completion, restart and task-history regressions — aea1472ae4c

### Phase 4: Verify and package Architect evidence

#### Automated

- [x] 4.1 Pass the complete Cron test shard and repository quality checks — ae0564d27ec
- [x] 4.2 Audit scope and implementation drift against the plan — ae0564d27ec
- [x] 4.3 Record final verification and Architect hand-off evidence — ae0564d27ec
