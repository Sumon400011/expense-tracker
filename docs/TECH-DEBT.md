# Technical Debt

## Debt Ledger

| Item | Location | Type | Risk | Effort | Priority | Status |
|---|---|---|---|---|---|---|
| Repeated verified-session work in layout/page/query paths | `lib/session.ts`, app routes, feature queries | Performance | Slower navigation and extra database reads | Small | High | Planned |
| Dashboard loads every historical transaction for running balance | `features/dashboard/queries.ts` | Performance/query shape | Payload and memory grow with account history | Small | High | Planned |
| Missing production p50/p95/p99 page timings | Deployment/Netlify runtime | Observability | Optimizations cannot be attributed confidently | Medium | High | Open |

## Smell Inventory

| Smell | Location | Refactoring | Status |
|---|---|---|---|
| Data-clump: dashboard result assembled across many independent queries | `features/dashboard/queries.ts` | Keep separate until profiling names the dominant step; optimize the balance query first | Planned |

## Sprout / Wrap Register

- No sprouts or wraps created in the baseline phase.

## Debt Budget & Broken-Windows Policy

- Fix high-priority measured performance debt in this journey before unrelated cleanup.
- Keep new optimization changes behavior-preserving and verify with the full unit suite.

## Adopted Conventions

- Never replace a full result with an aggregate unless behavior is pinned or covered by tests.
- Record before/after timings in PERFORMANCE.md and keep only changes that beat the baseline.
