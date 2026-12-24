export function buildAccountDeletionQueries(userId: string) {
  return [
    ["transactions", { userId }],
    ["budgets", { userId }],
    ["categories", { userId }],
    ["passwordResets", { userId }],
    ["telegramLinks", { userId }],
    ["telegramLinkCodes", { userId }],
    ["telegramUndos", { userId }],
    ["emailVerifications", { userId }],
    ["telegramUsage", { userId }],
    ["telegramRates", { userId }],
    ["invites", { usedBy: userId }],
  ] as const;
}
