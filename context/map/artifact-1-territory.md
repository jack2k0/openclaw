# Repository territory

Baseline: `openclaw/openclaw` at `1e83395d142ad69af466255eaaf481767a45927c` on 2026-08-01. The Architect branch intentionally freezes this SHA because `main` changes too quickly for stable analysis.

## Product and stack

OpenClaw is a local-first, multi-channel AI assistant platform. The published `openclaw` CLI boots a Gateway control plane used by CLI commands, web and native clients, plugins, channels, nodes, agents, and automations (`package.json:2-23`, `openclaw.mjs:83-91`, `docs/concepts/architecture.md:8-52`).

- TypeScript ESM with strict compiler settings (`tsconfig.json:3-26`).
- Node `>=22.22.3 <23 || >=24.15.0 <25 || >=25.9.0`; pnpm 11 is pinned (`package.json:2050-2053`).
- Commander CLI, WebSocket/Express Gateway, TypeBox and Zod validation, Kysely/SQLite persistence, Vitest, Vite/Lit, Playwright, and `croner` (`package.json:1940-2045`).
- Native clients include Swift macOS/iOS, Kotlin Android, and Rust/Tauri Linux applications.

## Scale

At the frozen SHA the repository contains 30,380 tracked files and 176 pnpm workspaces: the root, `ui`, 23 internal packages, 150 plugins, and one example. The largest territories are:

| Territory     | Tracked files | Responsibility                                                    |
| ------------- | ------------: | ----------------------------------------------------------------- |
| `src/`        |        12,864 | Gateway, CLI, agents, cron, channels, plugin loader, core runtime |
| `extensions/` |         8,853 | Provider, channel, tool, and capability plugins                   |
| `apps/`       |         2,078 | macOS, iOS, Android, Linux and companion surfaces                 |
| `ui/`         |         2,043 | Lit/Vite Control UI                                               |
| `scripts/`    |         1,191 | Build, checks, release and repository automation                  |
| `docs/`       |           851 | Published operator and architecture documentation                 |
| `packages/`   |           828 | Reusable contracts and runtime packages                           |
| `test/`       |           821 | Cross-cutting suites and test infrastructure                      |

The most common tracked languages are TypeScript (24,332 files), Markdown (1,208), Swift (1,080), JSON (684), Kotlin (429), YAML (415), and shell/MJS tooling.

## Architect scope

The selected bounded context is time-scheduled Cron execution. `src/cron` alone contains 325 TypeScript files and 84,849 lines, including roughly 28,649 production and 56,200 test lines. The implementation scope is narrower:

> Model the durable execution transition `scheduled → queued → running → terminal/recovered` for `at`, `every`, and `cron` schedules.

Excluded: stream and on-exit scheduling, trigger/script state, delivery implementation, Gateway protocol schemas, configuration, SQLite DDL, plugins, and native clients.

## Verification commands

```text
git ls-files | wc -l
git ls-files | awk -F/ '{c[$1]++} END {for (d in c) print c[d], d}' | sort -nr
find packages extensions examples -name package.json
git ls-files 'src/cron/**/*.ts' 'src/cron/*.ts' | wc -l
```
