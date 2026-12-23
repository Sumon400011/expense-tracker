# Testing

## Test Strategy

- Vitest unit suite for validation, formatting, ownership, and data-adjacent behavior.
- Playwright smoke tests for public auth pages.
- Production timing and database profile samples are recorded separately in PERFORMANCE.md.

## Safety Net Map

| Module | Pinned behaviors | Test files | Gaps |
|---|---|---|---|
| Dashboard filters | Valid month/range and reversed range validation | `tests/unit/dashboard.test.ts` | Query output/result semantics |
| Transactions | Money parsing, filter validation, regex escaping | `tests/unit/transactions.test.ts` | Pagination and balance behavior |
| Ownership | ObjectId and cross-user guards | `tests/unit/ownership.test.ts` | Database integration |
| Telegram parser | Timeout, malformed output, multi-item parsing | `tests/unit/telegram-gemini.test.ts` | Route integration |
| Session/auth | Basic auth unit coverage | `tests/unit/auth.test.ts` | Real login/navigation timing |

## Characterization Backlog

- [ ] Pin dashboard running-balance result for income, expense, and opening balance.
- [ ] Pin dashboard monthly totals, category totals, trend, recent rows, and budget alerts.
- [ ] Pin transactions pagination/count behavior for filter combinations.
- [ ] Capture production p50/p95/p99 for authenticated page navigation.

## CI Gates

- Unit suite must remain green.
- TypeScript and production build must pass.
- Performance gates are pending repeated production samples.
