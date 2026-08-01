# Contributors and evolution

## Baseline

- Frozen commit: `1e83395d142ad69af466255eaaf481767a45927c`, 2026-08-01.
- First repository commit: `f6dd362d39b8e30bd79ef7560aab9575712ccc11`, 2025-11-24.
- Cron arrived in `f9409cbe43d242770a60cd84f7251b78c7522a89`, 2025-12-13, with 1,262 inserted lines.
- The repository has 75,154 commits and 3,222 author-email identities at the baseline.

OpenClaw is young by calendar age but legacy-grade by scale and velocity. `src/cron` has 1,544 path-touching commits and 263 author-name identities. Peter Steinberger authored 54.2% of those commits; the top three authors account for 66.0%. Current-line blame for the core scheduler/store selection is even more concentrated: 88.2% belongs to one author. There is broad contribution but strongly concentrated architectural ownership.

## Hotspots

| Historical path         |  Churn | Touches | Interpretation                                 |
| ----------------------- | -----: | ------: | ---------------------------------------------- |
| `service/timer.ts`      | 11,500 |     201 | Former scheduler monolith, recently decomposed |
| `isolated-agent/run.ts` | 10,397 |     296 | Very high-risk execution/delivery seam         |
| `service/ops.ts`        |  6,408 |     131 | Former mutation/operation monolith             |
| `store.ts`              |  5,391 |      60 | Persistence migration and correction hotspot   |
| `service/jobs.ts`       |  4,622 |     124 | Aggregate creation and security policy hotspot |

There were 224 Cron-touching commits in July 2026 and 56 between July 25 and August 1. Pulling `main` during the exercise would invalidate line references, behavior baselines and blast-radius claims.

## Architectural evolution

1. `f9409cbe43d2` introduced scheduler, wakeups and run history.
2. A broad SQLite migration (`f91de52f0d23`) was reverted 18 minutes later (`694ca50e9775`), demonstrating migration risk. The later scoped migration landed successfully (`005da57957c9`).
3. Schedule semantics expanded from time-only to on-exit and durable stream sources (`68bfa42b9bfc`, `98742bc2c7f`).
4. Run history moved into the background task ledger (`4d9052929bcc`, `59003634ade3`).
5. Large timer and service operation modules were split (`06776e707b44`, `731a5d1e454`).
6. Recent fixes addressed lost queued work, jobs blocked by slow siblings, stale outcomes after edits, duplicate execution, durable delivery ambiguity and scheduler state persistence (`d957b157e04`, `6b48140a539`, `0073862e232`, `a877fe1b32a`, `50dee059a25`, `73aa80a632a`, `87d412d557e`).

## Ownership and risk decision

`src/cron/stagger.ts` and `src/cron/service/jobs.ts` are explicitly routed to the security team (`.github/CODEOWNERS:48-49`). The exercise therefore avoids changing authority policy, public schemas or job construction. The selected state-transition seam gives strong architectural learning while retaining the existing persistence format and entry points.
