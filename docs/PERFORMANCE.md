# Performance

## Baselines & Budgets

| Metric (p50/p95, throughput, cost) | Baseline (date) | Budget | Gate |
|---|---|---|---|
| Deployed login page response | 1.13s one-request sample (2026-12-24) | p95 < 1.0s | Pending production p50/p95 samples |
| Local login page TTFB/response | 0.78s one-request sample (2026-12-24) | p95 < 1.0s | Pending route-level repeated samples |
| Local health endpoint | 1.37s one-request sample (2026-12-24) | < 1.0s | Pending repeated samples |
| Dashboard month totals | 480ms warm/cold mix (2026-12-24) | < 300ms | Pending optimization measurement |
| Dashboard month totals (post-change) | 42ms (2026-12-24) | < 300ms | Pass |
| Dashboard category totals | 59ms (2026-12-24) | < 300ms | Pass on baseline |
| Dashboard all-transactions load | 56ms (2026-12-24) | N/A (remove oversized read) | Remove |
| Transactions page | 123ms (2026-12-24) | < 500ms | Pass on baseline |
| Budgets page | 61ms (2026-12-24) | < 500ms | Pass on baseline |

## Load Reality

- User-confirmed traffic/record-volume numbers are unknown.
- Production baseline is one public login sample plus a read-only representative database profile.
- The database profile used one existing user snapshot and did not mutate data.
- Real p50/p95/p99 production navigation measurements remain an evidence gap.

## Profile Findings

| Hotspot | Evidence (profiler/APM) | Suspected cause | Fix | Status |
|---|---|---|---|---|
| Dashboard month aggregation | 480ms baseline, 42ms post-change (2026-12-24) | Remote MongoDB/cold aggregate latency | Month aggregate retained; profile warm/cold and index predicate | Measured improvement |
| Dashboard running balance | Full transaction read 56ms baseline; grouped balance aggregate 41ms post-change | Loads every row when only a sum is needed | Use one grouped balance aggregate | Keep |
| App route session checks | Layout and page both call `requireVerifiedSession`; query layer can call it again | Repeated JWT/user database work within one render | Deduplicate verified session lookup with React `cache` | Planned |
| Public login latency | 1.13s deployed, 0.78s local | Hosting cold start/network plus rendered bundle/edge behavior | Add production timing samples after route changes | Awaiting evidence |

## Optimization Ledger

| Change | Before | After | Verdict (keep/revert) | Date |
|---|---|---|---|---|
| Replace dashboard full-history transaction load with aggregate balance | 56ms full-history profile; payload grew with history | 41ms grouped balance aggregate | Keep | 2026-12-24 |
| Cache verified session within one request | Layout, page, and query could repeat session lookup | Pending page-level production measurement | Adopted code change; pending evidence | 2026-12-24 |
