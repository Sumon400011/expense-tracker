import mongoose from "mongoose";
import { monthBefore } from "@/lib/dates";
import { escapeCsvFormula } from "@/lib/csv";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";

export type ReportRange = { dateFrom: string; dateTo: string; label: string };

export function validIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    dateFrom: `${month}-01`,
    dateTo: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function parseReportRange(input: string, today: string): ReportRange | null {
  const raw = input.trim().toLowerCase();
  if (!raw || raw === "today") return { dateFrom: today, dateTo: today, label: "Today" };

  if (raw === "week") {
    const end = new Date(`${today}T00:00:00Z`);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 6);
    const dateFrom = start.toISOString().slice(0, 10);
    return { dateFrom, dateTo: today, label: "This week" };
  }

  const currentMonth = today.slice(0, 7);
  if (raw === "month" || raw === "this month") {
    return { ...monthBounds(currentMonth), label: "This month" };
  }
  if (raw === "last-month" || raw === "last month") {
    const month = monthBefore(currentMonth);
    return { ...monthBounds(month), label: "Last month" };
  }
  if (/^\d{4}-\d{2}$/.test(raw)) {
    const month = raw;
    const bounds = monthBounds(month);
    if (!validIsoDate(`${month}-01`) || bounds.dateFrom.slice(0, 7) !== month) return null;
    return { ...bounds, label: month };
  }
  const fromTo = raw.match(/^(\d{4}-\d{2}-\d{2})\s*\.\.\s*(\d{4}-\d{2}-\d{2})$/);
  if (fromTo) {
    const [, dateFrom, dateTo] = fromTo;
    if (validIsoDate(dateFrom) && validIsoDate(dateTo) && dateFrom <= dateTo) {
      return { dateFrom, dateTo, label: `${dateFrom} to ${dateTo}` };
    }
    return null;
  }

  const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const december = raw.match(/(?:^|for\s+)(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?/);
  if (december) {
    const index = monthNames.indexOf(december[1]);
    const year = Number(december[2] || today.slice(0, 4));
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { ...monthBounds(month), label: month };
  }
  return null;
}

export function parseCompareRequest(text: string, today: string): [ReportRange, ReportRange] | null {
  const raw = text.trim().toLowerCase();
  if (!/\bcompare\b/.test(raw) && !/\bvs\b/.test(raw) && !/\bversus\b/.test(raw)) return null;
  const current = parseReportRange("this month", today);
  const previous = parseReportRange("last month", today);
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

export async function aggregateUserRange(userId: string, range: ReportRange): Promise<AggregatedReport> {
  const match = buildScopedRangeMatch(userId, range.dateFrom, range.dateTo);
  const budgetMonth = range.dateTo.slice(0, 7);

  const [totals, categoryRows, largest, budgets] = await Promise.all([
    Transaction.aggregate([
      { $match: match },
      { $group: { _id: "$type", total: { $sum: "$amount" } } },
    ]),
    Transaction.aggregate([
      { $match: { ...match, type: "expense" } },
      { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
      { $limit: 5 },
    ]),
    Transaction.find({ ...match, type: "expense" })
      .populate("categoryId", "name")
      .sort({ amount: -1, txnDate: -1 })
      .limit(3)
      .lean(),
    Budget.find({ userId, month: budgetMonth }).populate("categoryId", "name").lean(),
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

  const { income, expense, net } = calculateReportTotals(totals);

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
