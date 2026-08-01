# Repository structure

## Runtime map

```text
openclaw.mjs
  → dist/entry.js or source src/entry.ts
  → Commander command registry
      → gateway CLI
          → lazy Gateway server
              → typed JSON-over-WebSocket protocol
              → agents, sessions, channels, plugins, nodes
              → CronService
      → cron CLI / agent cron tool / plugin scheduled turns
          → cron.add / cron.update / cron.run / cron.list
```

The launcher selects the built entry (`openclaw.mjs:83-91`). The TypeScript entry performs runtime bootstrap (`src/entry.ts:1-38`, `src/entry.ts:97-130`). The command registry loads heavyweight command groups lazily (`src/cli/program/register.subclis-core.ts:38-63`, `src/cli/program/register.subclis-core.ts:193-203`). Gateway startup crosses another lazy boundary (`src/gateway/server.ts:1-36`).

## Workspace boundaries

```text
Core runtime              src/
Typed protocol            packages/gateway-protocol/
Stable plugin surface     src/plugin-sdk/ and packages/plugin-sdk/
Plugin implementations   extensions/
Control UI                ui/
Native clients            apps/
Operational docs          docs/
```

Core must remain plugin-agnostic. Plugins cross into core only through manifest, SDK and injected runtime seams (`AGENTS.md:90-100`). OpenClaw-owned state is SQLite-first and accessed through the prescribed Kysely boundary (`AGENTS.md:112-123`).

## Cron bounded context

```text
Public callers
  CLI / agent tool / plugins / claws
       ↓
Gateway ACL and validation
  src/gateway/server-methods/cron.ts
       ↓
CronService facade
  src/cron/service.ts
       ↓
Mutation + aggregate construction
  service/ops-mutations.ts → service/jobs.ts → jobs-validation.ts
       ↓
SQLite commit + rollback
  service/store.ts → cron/store.ts → cron/store/*
       ↓
Scheduler
  service/timer-scheduler.ts → run-admission.ts
       ↓
Execution adapters
  service/timer-execution.ts → isolated-agent / heartbeat / command / script
       ↓
Outcome projection
  service/timer-outcomes.ts → timer-outcome-finalization.ts
       ↓
Task ledger, status and next schedule
```

### Owners

- Gateway owns untrusted transport shape, caller scope, accounts and public protocol validation.
- Cron service owns the canonical job, scheduling invariants, durable mutations and run state.
- SQLite store owns persistence, quarantine and revision publication.
- Gateway composition owns adapters to agents, heartbeat, commands, scripts and plugins.
- Isolated-agent runtime owns session/model execution and outbound delivery.
- Task ledger owns run history.

### Build and test system

The root build is orchestrated by `scripts/build-all.mjs`; checks use `scripts/check.mjs`; the test matrix uses `scripts/test-projects.mjs` (`package.json:1457-1467`, `package.json:1887-1890`). Vitest projects divide core, architecture, Gateway, agents, CLI, cron, UI and plugin lanes (`test/vitest/vitest.config.ts:14-87`). CI and release use Node 24, so local evidence must not rely on the currently installed unsupported Node 26 runtime.
