# Implementation evidence

## Result

The OpenClaw Cron time-scheduled run flow now has one pure owner for durable marker interpretation and transitions. The refactor preserves the existing `CronJobState`, SQLite columns, transaction boundaries, process-local admission map, task ledger, schedule policy and public API.

Frozen comparison point:

- baseline: `1e83395d142ad69af466255eaaf481767a45927c`;
- branch: `architect/cron-domain-boundary`;
- supported toolchain: Node 24.15.0, pnpm 11.15.1.

## Before and after

Before, timer reservation, activation, cleanup, terminal projection and restart repair directly coordinated two optional fields:

```text
caller + lock + persistence + events + queuedAtMs/runningAtMs mutations
```

After, infrastructure retains orchestration while marker rules point inward to a pure module:

```text
timer / catch-up / recovery / outcome owner
        │
        ├── lock, reload, snapshot, commit, rollback, events, ledger
        │
        └── run-lifecycle.ts
              idle | queued | running | invalid
              reserve | exact activate | owned clear | terminal clear
```

The `invalid` projection makes a legacy dual-marker row visible instead of interpreting it as an ordinary lifecycle state. Exact cleanup can still repair an owned marker without discarding a different marker.

## Production changes

- `src/cron/service/run-lifecycle.ts`: pure lifecycle projection and closed transition results.
- `src/cron/service/timer-scheduler.ts`: regular automatic reservation and activation.
- `src/cron/service/timer-catchup.ts`: startup catch-up reservation and activation.
- `src/cron/service/run-admission.ts`: exact process-owned marker cleanup.
- `src/cron/service/timer-outcomes.ts`: explicit terminal marker clearing.
- `src/cron/service/ops-lifecycle.ts` and `startup-run-repair.ts`: explicit restart cleanup.
- `src/cron/service/jobs-scheduling.ts`: maintenance cleanup through the same transition owner.

No migration, schema, protocol, delivery, stream, on-exit, trigger, script or security-owned Cron file changed.

## Invariants made executable

1. Reservation applies only from idle.
2. Activation applies only to the exact queued timestamp.
3. Activation removes the queued marker before setting the running marker.
4. Stale reservations and impossible projections do not mutate state.
5. Process-owned cleanup removes only a matching marker.
6. Terminal/recovery cleanup is explicit and idempotent.
7. Unrelated `CronJobState` fields are preserved by every transition.

Eligibility, persistence-before-side-effects, schedule ownership, ledger reconciliation and event-after-commit remain integration invariants covered by existing service tests.

## Verification record

| Gate                                         | Result                                                                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pure lifecycle unit tests                    | 1 file, 18 tests passed                                                                                                                                                      |
| Frozen characterization suite plus lifecycle | 8 files, 176 tests passed after review hardening                                                                                                                             |
| Complete Cron shard in sandbox               | 159 files passed; 1937 tests passed; 4 tests blocked only by sandbox `listen`/`ps` permissions                                                                               |
| Permission-dependent retry                   | 2 files, 11 tests passed outside the sandbox, including all 4 previously blocked tests                                                                                       |
| Repository preflight guards                  | all 17 guards passed                                                                                                                                                         |
| Typecheck                                    | prod, scripts and test-root checks passed                                                                                                                                    |
| Changed-file lint                            | 9 touched TypeScript files passed Oxc with `--deny-warnings` and the core tsconfig                                                                                           |
| Full lint                                    | passed on 2026-08-29 (`pnpm lint`, exit 0) after the parent workspace dropped the removed `baseUrl`; previously blocked by `/Users/jack2k/git/10xdevs_builder/tsconfig.json` |
| Production build                             | passed in 2m 29s, including plugin SDK, runtime postbuild and Control UI                                                                                                     |
| Diff hygiene                                 | `git diff --check` and excluded-scope audit performed before final commit                                                                                                    |

The complete Cron result is established in two runs because the managed sandbox forbids local listeners and `ps`. The second run used only the two affected test files and passed all 11 tests.

Re-verified on 2026-08-29 outside the sandbox on Node 26.7.0 / pnpm 11.15.1, where a single run covers
everything the split runs covered: `node scripts/run-vitest.mjs src/cron` reports **161 files, 1946 tests
passed** in 131 s, exit 0. The pure lifecycle unit test reports 18 passed, and `src/cron/service` reports
27 files and 436 tests passed.

## Scope audit

Expected production surface is limited to the pure module, its unit test and seven existing Cron service modules. Generated build output remained ignored. The research/context artifacts are documentation only.

Intentional remaining debt:

- manual/stream preparation still owns its existing marker mutations;
- delivery remains a separate high-churn boundary;
- no repository port was added around SQLite;
- ~~the parent-workspace `baseUrl` incompatibility should be fixed in SecureSprint separately, not inside OpenClaw~~ — resolved 2026-08-29; `pnpm lint` now completes here with exit 0.

## Suggested evidence screenshots

1. `run-lifecycle.ts` beside its unit-test result (`18 passed`).
2. Focused characterization result (`8 files`, `176 tests`).
3. Complete Cron summary plus the permission-dependent retry (`1937` and `11` passed).
4. `git log --oneline 1e83395d..HEAD` showing the phased refactor commits.

## Architect narrative

The central decision was to model a tiny lifecycle value without redesigning persistence. This created an anti-corruption boundary between legacy optional fields and explicit domain transitions. The hardest part was preserving concurrency and crash-recovery ordering: persistence, rollback and task-ledger policy deliberately remained in the established infrastructure owners. The most valuable lesson was that a useful DDD refactor does not require replacing the whole architecture; making one high-risk invariant executable can reduce ambiguity while keeping the change reversible.
