# Verification baseline

Date: 2026-08-01  
Git SHA: `1e83395d142ad69af466255eaaf481767a45927c`  
Branch: `architect/cron-domain-boundary`

## Toolchain

- Node: `24.15.0`
- pnpm: `11.15.1`
- Install: frozen `pnpm-lock.yaml`
- Dependency result: 1,399 packages installed; supply-chain policy check passed for 1,599 lockfile entries.

The host default Node `26.5.0` is outside the range declared in `package.json`. All evidence therefore uses the isolated supported Node 24 toolchain.

## Test selection discovery

`pnpm test:fast <cron files>` is not a valid focused Cron command. `test/vitest/vitest.unit.config.ts` explicitly excludes `src/cron/**`, so Vitest correctly returned `No test files found`. This failed discovery command is not a product test failure.

The authoritative focused configuration is `test/vitest/vitest.cron.config.ts`, which includes `src/cron/**/*.test.ts`.

## Passing baseline

```text
node scripts/run-vitest.mjs run \
  --config test/vitest/vitest.cron.config.ts \
  src/cron/service.prevents-duplicate-timers.test.ts \
  src/cron/service.restart-catchup.test.ts \
  src/cron/service/ops.regression.test.ts \
  src/cron/service/timer.regression.test.ts \
  src/cron/service/timer.batch-finalization.test.ts \
  src/cron/service.persists-delivered-status.test.ts \
  src/cron/task-run-history.test.ts
```

Result:

```text
Test Files  7 passed (7)
Tests       158 passed (158)
Duration    14.04s
```

This is the pre-refactor characterization baseline. The same selection must pass after each lifecycle transition slice, followed by the complete Cron shard and repository checks at closeout.
