# Cron Run Lifecycle Boundary

`src/cron/service/**` owns scheduling, admission, execution hand-off and outcome
projection for cron jobs. Run-state interpretation is **not** distributed here any
more; it has a single owner.

## Single Transition Owner

- `run-lifecycle.ts` is the only place that decides what `queuedAtMs` and
  `runningAtMs` mean and which transitions are legal. It is pure: no store, no
  lock, no clock, no events.
- Callers pass the current `CronJobState` projection and act on the returned
  outcome. They do not re-derive the rule.
- The projection is closed: `idle`, `queued`, `running`, `invalid`. `invalid`
  surfaces a legacy dual-marker row instead of silently reading it as a normal
  state — do not collapse it into `idle`.

## Rules

- Never write `queuedAtMs` or `runningAtMs` directly from a service module. Route
  the transition through `run-lifecycle.ts` and persist its result.
- Reservation applies only from `idle`. Activation applies only to the exact
  queued timestamp, and clears the queued marker before setting the running one.
- Process-owned cleanup removes only a marker it owns; terminal and recovery
  cleanup is explicit and idempotent.
- Every transition preserves unrelated `CronJobState` fields. A transition that
  needs to touch another field is a design change, not an implementation detail.
- Infrastructure keeps its existing responsibilities: SQLite transactions, locks,
  rollback, event emission after commit, task-ledger reconciliation and schedule
  policy stay in the calling modules.

## Known Exceptions

- `ops-mutations.ts` and `ops-run-preparation.ts` still own their markers for the
  manual and stream preparation path. This is recorded debt, not a pattern to copy.
- `../public-job.ts` strips `queuedAtMs` from the outgoing copy. That is a
  projection concern and not a lifecycle transition.

## Before Changing This

Read `context/domain/02-invariant-aggregate-refactor.md` for the invariant this
boundary protects, and `context/changes/openclaw-cron-architecture/research.md`
for the writer inventory that motivated it. `jobs.ts` is CODEOWNERS-routed to the
security team; job construction and authority policy are out of scope here.
