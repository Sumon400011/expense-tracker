# Architecture Optimization Plan

## Context

- Started: 2026-12-24
- System: Next.js 16, React 19, MongoDB/Mongoose expense tracker, deployed on Netlify.
- Evidence: only user complaints so far: initial load and navigation between pages feel slow.
- Hot paths: initial app load, dashboard, transactions, categories, budgets, and profile.
- Current target: p95 page load under 1 second.
- Load numbers: unknown; they must be established during Phase 1.
- Existing behavior: automated unit suite is reported green.

Mode: architecture-optimization skill installed; constituent phase skills will be invoked when available and fallback briefs used otherwise.

## Phase Status

| Phase | Skill | Status | Artifact | Date |
|---|---|---|---|---|
| 1 | working-with-legacy-code | done | TESTING.md, TECH-DEBT.md, PERFORMANCE.md | 2026-12-24 |
| 2 | clean-architecture | pending | ARCHITECTURE.md | |
| 3 | software-design-philosophy | pending | TECH-DEBT.md | |
| 4 | refactoring-patterns | pending | TECH-DEBT.md, TESTING.md | |
| 5 | system-design | done | PERFORMANCE.md, ARCHITECTURE.md | 2026-12-24 |
| 6 | ddia-systems | pending | ARCHITECTURE.md, PERFORMANCE.md | |
| 7 | release-it | pending | RELIABILITY.md | |
| 8 | pragmatic-programmer | pending | PERFORMANCE.md, TECH-DEBT.md, TESTING.md | |

## Key Decisions

| Date | Phase | Decision | Rationale |
|---|---|---|---|
| 2026-12-24 | Intake | Optimize the full journey, starting with the measured baseline and p95 target under 1 second | User confirmed full scope and the target; traffic and production timing data are not yet known. |
| 2026-12-24 | Phase 1 | Approve the baseline and proceed to measured fixes | 35/35 unit tests pass; one deployed login sample is 1.13s and the sampled dashboard month aggregation is 480ms. |

## Next Actions

- [ ] Replace dashboard full-history loading with an aggregate running balance.
- [ ] Deduplicate verified-session lookup within one request.
- [ ] Re-measure dashboard/database hot paths and record before/after.
