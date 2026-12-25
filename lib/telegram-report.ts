import mongoose from "mongoose";
import { addDays, endOfMonth, isoDate, shiftMonth, startOfMonth, weekStartFor } from "@/lib/dates";
import { escapeCsvFormula } from "@/lib/csv";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";

export type ReportRange = { dateFrom: string; dateTo: string; label: string };
export type RangeKind =
  | "today" | "yesterday" | "this_week" | "last_week" | "this_month" | "last_month"
  | "last_n_months" | "this_year" | "last_year" | "month" | "custom" | "all_time";
export type ReportIntent = {
  intent: "report" | "query";
  range: { kind: RangeKind; n?: number; month?: string; from?: string; to?: string };
  typeFilter?: "expense" | "income" | "both";
  category?: string;
  search?: string;
  groupBy?: "none" | "category" | "month" | "day";
  detail?: "summary" | "top_expenses" | "list";
  listLimit?: number;
};

export function validIsoDate(value: string) {
  return isoDate(value) !== null;
}

function monthBounds(month: string) {
  return { dateFrom: startOfMonth(month), dateTo: endOfMonth(month) };
}

function normalizeMonth(value: string | undefined) {
  if (!value) return null;
  const m = value.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return null;
  return m;
}

function normalizeDateOrMonth(value: string | undefined, end = false) {
  if (!value) return null;
  const v = value.trim();
  const asDate = isoDate(v);
  if (asDate) return asDate;
  const asMonth = normalizeMonth(v);
  if (!asMonth) return null;
  return end ? endOfMonth(asMonth) : startOfMonth(asMonth);
}

export function resolveReportRange(
  range: ReportIntent["range"],
  today: string,
  weekStart: "saturday" | "sunday" | "monday" = "saturday",
): ReportRange | null {
  const currentMonth = today.slice(0, 7);
  switch (range.kind) {
    case "today":
      return { dateFrom: today, dateTo: today, label: "Today" };
    case "yesterday": {
      const d = addDays(today, -1);
      return { dateFrom: d, dateTo: d, label: "Yesterday" };
    }
    case "this_week": {
      const start = weekStartFor(today, weekStart);
      return { dateFrom: start, dateTo: today, label: "This week" };
    }
    case "last_week": {
      const thisStart = weekStartFor(today, weekStart);
      const end = addDays(thisStart, -1);
      const start = addDays(end, -6);
      return { dateFrom: start, dateTo: end, label: "Last week" };
    }
    case "this_month":
      return { ...monthBounds(currentMonth), label: "This month" };
    case "last_month": {
      const m = shiftMonth(currentMonth, -1);
      return { ...monthBounds(m), label: "Last month" };
    }
    case "last_n_months": {
      const n = Math.max(1, Math.min(24, Math.floor(range.n || 1)));
      const endMonth = shiftMonth(currentMonth, -1);
      const startMonth = shiftMonth(endMonth, -(n - 1));
      return {
        dateFrom: startOfMonth(startMonth),
        dateTo: endOfMonth(endMonth),
        label: `Last ${n} month${n === 1 ? "" : "s"}`,
      };
    }
    case "this_year": {
      const y = today.slice(0, 4);
      return { dateFrom: `${y}-01-01`, dateTo: `${y}-12-31`, label: `This year (${y})` };
    }
    case "last_year": {
      const y = String(Number(today.slice(0, 4)) - 1);
      return { dateFrom: `${y}-01-01`, dateTo: `${y}-12-31`, label: `Last year (${y})` };
    }
    case "month": {
      const m = normalizeMonth(range.month);
      if (!m) return null;
      return { ...monthBounds(m), label: m };
    }
    case "custom": {
      const from = normalizeDateOrMonth(range.from, false);
      const to = normalizeDateOrMonth(range.to, true);
      if (!from || !to || from > to) return null;
      return { dateFrom: from, dateTo: to, label: `${from} to ${to}` };
    }
    case "all_time":
      return { dateFrom: "0000-01-01", dateTo: today, label: "All time" };
    default:
      return null;
  }
}

export function parseReportRange(
  input: string,
  today: string,
  options?: { weekStart?: "saturday" | "sunday" | "monday" },
): ReportRange | null {
  const raw = input.trim().toLowerCase();
  const weekStart = options?.weekStart ?? "saturday";
  if (!raw || raw === "today") return resolveReportRange({ kind: "today" }, today, weekStart);
  if (raw === "yesterday") return resolveReportRange({ kind: "yesterday" }, today, weekStart);
  if (raw === "week" || raw === "this week") return resolveReportRange({ kind: "this_week" }, today, weekStart);
  if (raw === "last week") return resolveReportRange({ kind: "last_week" }, today, weekStart);
  if (raw === "month" || raw === "this month") return resolveReportRange({ kind: "this_month" }, today, weekStart);
  if (raw === "last-month" || raw === "last month") return resolveReportRange({ kind: "last_month" }, today, weekStart);
  if (raw === "this year") return resolveReportRange({ kind: "this_year" }, today, weekStart);
  if (raw === "last year") return resolveReportRange({ kind: "last_year" }, today, weekStart);
  if (raw === "all" || raw === "all time" || raw === "all-time") return resolveReportRange({ kind: "all_time" }, today, weekStart);
  const lastN = raw.match(/^last\s+(\d{1,2})\s+months?$/);
  if (lastN) return resolveReportRange({ kind: "last_n_months", n: Number(lastN[1]) }, today, weekStart);
  const ym = raw.match(/^(\d{4}-\d{2})$/);
  if (ym) return resolveReportRange({ kind: "month", month: ym[1] }, today, weekStart);
  const fromTo = raw.match(/^(\d{4}-\d{2}(?:-\d{2})?)\s*(?:\.\.|to)\s*(\d{4}-\d{2}(?:-\d{2})?)$/);
  if (fromTo) return resolveReportRange({ kind: "custom", from: fromTo[1], to: fromTo[2] }, today, weekStart);

  const monthNames = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const named = raw.match(/(?:^|for\s+)(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?/);
  if (named) {
    const index = monthNames.indexOf(named[1]);
    const year = Number(named[2] || today.slice(0, 4));
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return resolveReportRange({ kind: "month", month }, today, weekStart);
  }
  return null;
}

export function parseCompareRequest(text: string, today: string, weekStart: "saturday" | "sunday" | "monday" = "saturday"): [ReportRange, ReportRange] | null {
  const raw = text.trim().toLowerCase();
  if (!/\bcompare\b/.test(raw) && !/\bvs\b/.test(raw) && !/\bversus\b/.test(raw)) return null;
  const current = parseReportRange("this month", today, { weekStart });
  const previous = parseReportRange("last month", today, { weekStart });
  return current && previous ? [current, previous] : null;
}

export function buildScopedRangeMatch(userId: string, dateFrom: string, dateTo: string) {
  return {
    userId: mongoose.Types.ObjectId.createFromHexString(userId),
    txnDate: { $gte: dateFrom, $lte: dateTo },
  };
}

export type AggregatedReport = {
  income: number;
  expense: number;
  net: number;
  categoryTotals: Array<{ name: string; color: string; total: number }>;
  largestExpenses: Array<{ amount: number; txnDate: string; categoryName: string; note: string }>;
  budgets: Array<{ name: string; spent: number; limit: number; over: boolean }>;
};

export function calculateReportTotals(rows: Array<{ _id: "income" | "expense"; total: number }>) {
  const income = rows.find((row) => row._id === "income")?.total ?? 0;
  const expense = rows.find((row) => row._id === "expense")?.total ?? 0;
  return { income, expense, net: income - expense };
}

export function escapeTelegramText(value: string) {
  return escapeHtml(value);
}

export async function aggregateScoped(
  userId: string,
  match: Record<string, unknown>,
  budgetMonth: string,
  options: { categoryLimit?: number; largestLimit?: number; includeBudgets?: boolean } = {},
): Promise<AggregatedReport> {
  const categoryLimit = options.categoryLimit ?? 5;
  const largestLimit = options.largestLimit ?? 3;
  const includeBudgets = (options.includeBudgets ?? true) && match.type !== "income";

  const [totals, categoryRows, largest, budgets] = await Promise.all([
    Transaction.aggregate([
      { $match: match },
      { $group: { _id: "$type", total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      { $match: { ...match, type: "expense" } },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
      { $limit: categoryLimit },
    ]),
    Transaction.find({ ...match, type: "expense" })
      .populate("categoryId", "name")
      .sort({ amount: -1, txnDate: -1 })
      .limit(largestLimit)
      .lean(),
    includeBudgets
      ? Budget.find({ userId, month: budgetMonth }).populate("categoryId", "name").lean()
      : Promise.resolve([]),
  ]);

  const categoryIds = categoryRows.map((row) => row._id).filter(Boolean);
  const allCategoryIds = [
    ...categoryIds,
    ...budgets.map((budget) => budget.categoryId ? (budget.categoryId as unknown as { _id: unknown })._id : null).filter(Boolean),
  ];
  const categories = allCategoryIds.length
    ? await Category.find({ _id: { $in: allCategoryIds }, userId }).lean()
    : [];
  const categoryMap = new Map(categories.map((category) => [String(category._id), category]));

  const { income, expense, net } = calculateReportTotals(totals as Array<{ _id: "income" | "expense"; total: number }>);

  const budgetCategoryIds = budgets
    .map((budget) => budget.categoryId ? String((budget.categoryId as unknown as { _id: unknown })._id) : "")
    .filter(Boolean);
  const spentRows = budgetCategoryIds.length
    ? await Transaction.aggregate([
        { $match: { ...match, type: "expense", categoryId: { $in: budgetCategoryIds.map((id) => mongoose.Types.ObjectId.createFromHexString(id)) } } },
        { $group: { _id: "$categoryId", spent: { $sum: "$amount" } } },
      ])
    : [];
  const spentMap = new Map(spentRows.map((row) => [String(row._id), row.spent]));

  return {
    income,
    expense,
    net,
    categoryTotals: categoryRows.map((row) => ({
      name: categoryMap.get(String(row._id))?.name ?? "Category",
      color: (categoryMap.get(String(row._id)) as unknown as { color?: string } | undefined)?.color ?? "#64748b",
      total: row.total,
    })),
    largestExpenses: largest.map((transaction) => ({
      amount: transaction.amount,
      txnDate: transaction.txnDate,
      categoryName: (transaction.categoryId as unknown as { name?: string } | null)?.name ?? "Category",
      note: transaction.note || "",
    })),
    budgets: budgets.map((budget) => {
      const categoryId = budget.categoryId ? String((budget.categoryId as unknown as { _id: unknown })._id) : "";
      const spent = spentMap.get(categoryId) ?? 0;
      return {
        name: (budget.categoryId as unknown as { name?: string } | null)?.name ?? "Category",
        spent,
        limit: budget.amount,
        over: spent > budget.amount,
      };
    }),
  };
}

export async function aggregateUserRange(userId: string, range: ReportRange): Promise<AggregatedReport> {
  return aggregateScoped(userId, buildScopedRangeMatch(userId, range.dateFrom, range.dateTo), range.dateTo.slice(0, 7));
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function formatPaisa(paisa: number) {
  return `৳${(paisa / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function splitTelegramText(text: string, limit = 4096) {
  if (text.length <= limit) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > limit) {
    let splitAt = remaining.lastIndexOf("\n", limit);
    if (splitAt < limit / 2) splitAt = limit;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).replace(/^\n/, "");
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export function formatReport(label: string, report: AggregatedReport) {
  const lines = [`<b>Report: ${escapeHtml(label)}</b>`, ""];
  lines.push(`Income: <b>${formatPaisa(report.income)}</b>`);
  lines.push(`Expense: <b>${formatPaisa(report.expense)}</b>`);
  lines.push(`Net: <b>${formatPaisa(report.net)}</b>`);
  lines.push("", "<b>Top expense categories</b>");
  if (!report.categoryTotals.length) {
    lines.push("None");
  } else {
    for (const category of report.categoryTotals) {
      const percent = report.expense ? (category.total / report.expense) * 100 : 0;
      lines.push(`${escapeHtml(category.name)}: ${formatPaisa(category.total)} (${percent.toFixed(1)}%)`);
    }
  }
  lines.push("", "<b>Budgets</b>");
  if (!report.budgets.length) {
    lines.push("No budgets");
  } else {
    for (const budget of report.budgets) {
      lines.push(`${escapeHtml(budget.name)}: ${formatPaisa(budget.spent)} / ${formatPaisa(budget.limit)}${budget.over ? " [OVER]" : ""}`);
    }
  }
  lines.push("", "<b>Largest expenses</b>");
  if (!report.largestExpenses.length) {
    lines.push("None");
  } else {
    for (const expense of report.largestExpenses) {
      const note = expense.note ? ` — ${expense.note}` : "";
      lines.push(`${expense.txnDate} • ${escapeHtml(expense.categoryName)} • ${formatPaisa(expense.amount)}${escapeHtml(note)}`);
    }
  }
  return splitTelegramText(lines.join("\n"));
}

export function formatCategoryComparison(
  currentLabel: string,
  previousLabel: string,
  current: AggregatedReport,
  previous: AggregatedReport,
) {
  const names = [...new Set([
    ...current.categoryTotals.map((item) => item.name),
    ...previous.categoryTotals.map((item) => item.name),
  ])];
  const currentMap = new Map(current.categoryTotals.map((item) => [item.name, item.total]));
  const previousMap = new Map(previous.categoryTotals.map((item) => [item.name, item.total]));
  const lines = [
    `<b>Category comparison</b>`,
    `${escapeHtml(currentLabel)} vs ${escapeHtml(previousLabel)}`,
    "",
  ];
  if (!names.length) lines.push("No expense categories");
  for (const name of names) {
    const difference = (currentMap.get(name) ?? 0) - (previousMap.get(name) ?? 0);
    const sign = difference >= 0 ? "+" : "-";
    lines.push(`${escapeHtml(name)}: ${sign}${formatPaisa(Math.abs(difference))}`);
  }
  lines.push("", `Income difference: ${formatPaisa(current.income - previous.income)}`);
  lines.push(`Expense difference: ${formatPaisa(current.expense - previous.expense)}`);
  return splitTelegramText(lines.join("\n"));
}

export function buildTransactionCsv(
  transactions: Array<{
    txnDate: string;
    type: "income" | "expense";
    categoryId: unknown;
    amount: number;
    note: string;
  }>,
) {
  const rows = [
    ["Date", "Type", "Category", "Amount (BDT)", "Note"].map(escapeCsvFormula).join(","),
    ...transactions.map((transaction) => [
      transaction.txnDate,
      transaction.type,
      (transaction.categoryId as unknown as { name?: string } | null)?.name ?? "",
      (transaction.amount / 100).toFixed(2),
      transaction.note,
    ].map(escapeCsvFormula).join(",")),
  ];
  return `\ufeff${rows.join("\r\n")}`;
}
