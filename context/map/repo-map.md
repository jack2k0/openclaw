---
date: 2026-08-01
last_updated: 2026-08-29
last_updated_by: Claude
baseline_commit: 1e83395d142ad69af466255eaaf481767a45927c
repository: openclaw/openclaw
topic: "Onboarding map for the OpenClaw repository"
tags: [map, onboarding, synthesis]
window: "activity measured over the 12 months ending 2026-08-01"
---

# OpenClaw repository map

Synthesis of [`artifact-1-territory.md`](artifact-1-territory.md), [`artifact-2-structure.md`](artifact-2-structure.md)
and [`artifact-3-contributors.md`](artifact-3-contributors.md). Frozen at `1e83395d142`, 2026-08-01.

## 1. TL;DR

OpenClaw is a platform monorepo built around a local Gateway that brokers between chat channels, model
agents and a plugin system; 30,380 tracked files across 176 pnpm workspaces and 75,154 commits, all of it
written since 2025-11-24. Calendar-young, legacy-grade: the velocity, not the age, is what makes it hard.
Work concentrates in `extensions/` (18,184 commits over the last year) and `src/agents/` (12,767) — the two
largest single areas, though together still under half of all measured activity. The pain is not structural sprawl — the plugin seam and the transaction
boundaries are genuinely well drawn — but the density of state that lives in optional persisted fields and
is written by many procedural owners. `src/cron` is the clearest instance and the area this map covers at
code-flow depth. Everything else is mapped at subsystem level only.

```mermaid
flowchart TD
  L["Launcher and CLI<br/>openclaw.mjs, src/entry.ts, src/cli/"]
  G["Gateway<br/>src/gateway/ · composition root"]
  P["Protocol<br/>packages/gateway-protocol/"]
  A["Agents<br/>src/agents/ · model, session, tools"]
  X["Plugins<br/>src/plugins/, src/plugin-sdk/, extensions/"]
  C["Channels<br/>src/channels/ · transports"]
  R["Cron<br/>src/cron/ · scheduling and execution"]
  S["Storage<br/>src/state/, src/cron/store*.ts · SQLite"]
  U["Clients<br/>ui/, apps/"]
  O["Operations<br/>scripts/, .github/, deploy/"]

  L --> G
  G --> P
  G --> A
  G --> X
  G --> R
  A --> X
  X --> C
  R --> A
  R --> S
  A --> S
  U -. "JSON over WebSocket" .-> P
  O -. builds and releases .-> L
```

## 2. Territory

| Area              | Files | Commits, last 12 months | Depth                                                  |
| ----------------- | ----: | ----------------------: | ------------------------------------------------------ |
| `extensions/`     | 8,853 |                  18,184 | broad and shallow — many independent plugins           |
| `src/agents/`     | 2,663 |                  12,767 | deep — model, session and tool execution               |
| `docs/`           |   851 |                  10,379 | shallow, very high churn                               |
| `scripts/`        | 1,191 |                   7,402 | shallow, high churn — the checks and release machinery |
| `src/gateway/`    | 1,448 |                   6,744 | deep — authenticated control plane                     |
| `apps/`           | 2,078 |                   4,804 | deep, and outside the TypeScript graph                 |
| `src/plugins/`    |   833 |                   4,698 | medium — the loader                                    |
| `ui/`             | 2,043 |                   4,266 | medium                                                 |
| `src/plugin-sdk/` |   614 |                   2,816 | the stable external seam                               |
| `src/channels/`   |   436 |                   1,862 | medium                                                 |
| `src/cron/`       |   325 |                   1,544 | deep for its size                                      |
| `packages/`       |   828 |                   1,166 | the versioned contracts                                |

Directory size and real activity disagree in both directions. `docs/` holds 851 files but takes 10,379
commits — more than `src/gateway/`, which is three times larger and far more dangerous to touch. Conversely
`src/cron/` looks small at 325 files and 1,544 commits, yet it is where duplicate runs, stale outcomes and
restart-recovery bugs kept reappearing. File count is a poor proxy for either risk or attention here.

Cron activity over the window: 22 commits in 2025-12, then 105, 238, 239, 295, 308 through May 2026, 106 in
June, 226 in July. The dip in June and the July spike are the shape of a subsystem being decomposed and then
repeatedly repaired — `service/timer.ts` and `service/ops.ts` were both split during this period.

## 3. Real coupling

Three different kinds of knowledge are mixed below and each is labelled, because they carry different weight.

**From the import graph** (computed for `src/cron` only: 165 production modules, 899 internal edges):

- `src/cron/types.ts` is the hub, with fan-in 84. Nearly every Cron module depends on it, so a change to the
  persisted shape is a subsystem-wide event.
- `src/cron/service/state.ts` (fan-in 32) and `src/cron/service/jobs.ts` (fan-in 15) are the secondary hubs.
- The heaviest consumers are `isolated-agent/run-prepare.ts` (fan-out 31), `isolated-agent/run-executor.ts`
  (30) and `isolated-agent/run.ts` (22). Execution and delivery pull from everywhere; the scheduler does not.
- **Zero import cycles** inside `src/cron`.

**From git history** (co-change over the last 12 months, production files only) — this is coupling the import
graph does _not_ show, because these files change together without importing each other:

| Times changed together | Pair                                                           |
| ---------------------: | -------------------------------------------------------------- |
|                     58 | `service/ops.ts` + `service/timer.ts`                          |
|                     51 | `isolated-agent/run.test-harness.ts` + `isolated-agent/run.ts` |
|                     46 | `isolated-agent/run-executor.ts` + `isolated-agent/run.ts`     |
|                     42 | `service/state.ts` + `service/timer.ts`                        |
|                     38 | `service/jobs.ts` + `service/timer.ts`                         |
|                     34 | `service/jobs.ts` + `types.ts`                                 |

The first and fourth rows are the important ones: mutation operations, timer scheduling and service state form
a triangle that moves as a unit. That is the lifecycle debt this map's companion analysis targets.

**Unknown.** No dependency graph was computed outside `src/cron`. For `src/agents/`, `src/gateway/`,
`extensions/`, `ui/` and `packages/` this map says _unknown coupling_, not _no coupling_ — the measurement was
never made. `apps/ios` and `apps/android` are Swift and Kotlin and have no TypeScript graph at all, so their
relationship to the Gateway is visible only through the protocol package and through git history.

**Coupling by regeneration, not by editing.** `CHANGELOG.md` (3.3 MB) is generated at release time and
`appcast.xml` (290 KB) is a release feed. Both appear in co-change statistics for almost every release and
neither indicates that a human reasoned about two files together. Discount them.

## 4. Risk zones

| Zone                                                | Why                                                                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/cron/service/timer.ts` and its successors      | churn 11,500 across 201 touches; the former scheduler monolith, decomposed recently and still the densest concurrency logic in the subsystem                    |
| `src/cron/isolated-agent/run.ts`                    | churn 10,397 across 296 touches; the execution and delivery seam, where idempotency bugs actually landed                                                        |
| `src/cron/store.ts` and the SQLite path             | churn 5,391; a broad migration here was reverted 18 minutes after landing (`f91de52f0d23` → `694ca50e9775`) before a scoped one succeeded                       |
| `src/cron/service/jobs.ts`                          | churn 4,622; aggregate construction _and_ security policy in one file, and it is CODEOWNERS-routed to `@openclaw/openclaw-secops`                               |
| Persisted run markers (`queuedAtMs`, `runningAtMs`) | ten production modules write them across thirty-six sites; no single owner enforces the valid transitions                                                       |
| `packages/gateway-protocol/`                        | small and quiet, but it is the wire contract for `ui/` and both native apps; a breaking change here is invisible in the TypeScript graph for the mobile clients |

## 5. Who to ask

Ownership is concentrated far more than the contributor count suggests: `src/cron` has 261 distinct author
names, but one person authored 54.2% of its commits and the top three account for 66.0%. Current-line blame on
the core scheduler and store selection is 88.2% one author.

| Zone                                              | Ask                                                                                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cron scheduling, timers, run lifecycle            | Peter Steinberger (837 of 1,544 Cron commits; 88.2% blame on the scheduler core)                                                                   |
| Cron execution and delivery                       | Peter Steinberger, then Vincent Koc (116 Cron commits)                                                                                             |
| `src/cron/stagger.ts`, `src/cron/service/jobs.ts` | **`@openclaw/openclaw-secops`** — explicitly routed in `.github/CODEOWNERS:48-49`; do not change authority policy or job construction without them |
| Broader Cron history and regressions              | Shakker (66 commits), Ayaan Zaidi (37)                                                                                                             |
| Anything outside Cron                             | not measured — see Limits                                                                                                                          |

## 6. First day

Read in this order. This is a path from "what is this process" to "where does the risk live", not a file listing.

1. `AGENTS.md` — root policy and routing. It is the contract the rest of the repository is written against.
2. `openclaw.mjs` and `src/entry.ts` — how the process actually boots and which entry gets selected.
3. `src/gateway/server.ts` — the composition root; everything downstream is wired here.
4. `packages/gateway-protocol/` — the typed wire contract shared with `ui/` and both native apps.
5. `src/cron/types.ts` — the fan-in-84 hub, and where the persisted compatibility shape is defined.
6. `src/cron/service/timer-scheduler.ts` — the reservation and activation path, the densest logic in Cron.
7. `src/cron/service/run-lifecycle.ts` — the pure transition owner introduced on this branch; read it against
   the writers listed in `../changes/openclaw-cron-architecture/research.md`.
8. `.github/CODEOWNERS` — who has to review what before it can land.

## 7. Limits

- **Window.** Activity, churn and co-change are measured over the 12 months ending 2026-08-01. The repository
  is only nine months old at that point, so the window is nearly the whole history — but "nearly" is doing work
  in the December 2025 figures, which cover a partial month.
- **Method.** Territory and ownership come from git history. Coupling inside `src/cron` comes from a computed
  import graph over 165 production modules. Coupling everywhere else comes from git co-change only. Structural
  claims in the companion research were re-verified with ast-grep; the numbers in _this_ document were not.
- **Depth is deliberately uneven.** Only `src/cron` is mapped at code-flow level. Treat every other area's
  description as an orientation label, not an analysis.
- **What this map does not say.** It does not rank code quality, does not describe runtime performance, does not
  cover the Swift and Kotlin clients beyond their protocol boundary, and does not tell you whether a hotspot is
  hot because it is fragile or because it is simply where the product is being built. Churn is an attention
  signal, not a defect count.
