# OpenClaw repository map

## Executive view

OpenClaw is a platform monorepo centered on a local Gateway. It is not appropriate to model all 30,380 tracked files at equal depth. The full territory is mapped at subsystem level; the Cron execution lifecycle is mapped at code-flow level.

| Area             | Entry or boundary                                | Responsibility                                       |
| ---------------- | ------------------------------------------------ | ---------------------------------------------------- |
| Launcher and CLI | `openclaw.mjs`, `src/entry.ts`, `src/cli/`       | Process bootstrap and commands                       |
| Gateway          | `src/gateway/server.ts`, `server.impl.ts`        | Authenticated control plane and composition root     |
| Protocol         | `packages/gateway-protocol/`                     | Runtime schemas and typed wire contract              |
| Agents           | `src/agents/`                                    | Model/session/tool execution                         |
| Plugins          | `src/plugins/`, `src/plugin-sdk/`, `extensions/` | Stable extension seam and implementations            |
| Channels         | `src/channels/`, channel plugins                 | Messaging transport abstractions                     |
| Cron             | `src/cron/`                                      | Job specification, scheduling, execution and history |
| Storage          | `src/state/`, `src/cron/store*`                  | SQLite-owned durable state                           |
| Clients          | `ui/`, `apps/`                                   | Control UI and native clients                        |
| Operations       | `scripts/`, `.github/`, `deploy/`                | Build, checks, release and deployment                |

## Selected feature

An isolated `agentTurn` job with announce delivery is the representative vertical trace:

```text
cron add
  → Gateway normalization, ACL and validation
  → CronService.add
  → canonical CronJob construction and invariant validation
  → SQLite commit
  → timer detects due job
  → durable queued reservation
  → durable running activation
  → isolated agent execution and delivery
  → outcome projection
  → terminal state + next run + task history commit
```

The principal legacy seam is the run lifecycle embedded in parallel optional fields (`queuedAtMs`, `runningAtMs`, terminal fields) whose writers are spread across reservation, activation, finalization and startup repair. The target architecture centralizes transition rules in pure functions while preserving the exact public and SQLite shapes.

See:

- `artifact-1-territory.md` for scale and scope.
- `artifact-2-structure.md` for subsystem and bounded-context structure.
- `artifact-3-contributors.md` for history, ownership and churn.
- `context/changes/openclaw-cron-architecture/feature-analysis.md` for the code trace.
- `context/changes/openclaw-cron-architecture/technical-debt.md` for risks and gaps.
