import mongoose from "mongoose";
import {
  aggregateScoped,
  buildScopedRangeMatch,
  escapeTelegramText,
  formatPaisa,
  resolveReportRange,
  type ReportRange,
  type ReportIntent,
} from "@/lib/telegram-report";
import { Transaction } from "@/models/Transaction";
import { Category } from "@/models/Category";

export const MAX_QUERY_MONTHS = 24;
export const MAX_LIST_ITEMS = 20;
export const MAX_TOP_CATEGORIES = 5;

export type CategoryMatch =
  | { status: "none" }
  | { status: "category"; name: string; categoryId: string; matchedOn: "category" | "note" }
  | { status: "not_found"; closest: string[] };

export function matchCategoryOrNote(
  hint: string,
  categories: Array<{ _id: unknown; name: string; type: "income" | "expense" }>,
  notes: string[] = [],
  typeFilter: "expense" | "income" | "both" = "both",
): CategoryMatch {
  const q = hint.trim().toLowerCase();
  if (!q) return { status: "none" };
  const pool = categories.filter((c) => typeFilter === "both" || c.type === typeFilter);

  const exact = pool.find((c) => c.name.toLowerCase() === q);
  if (exact) return { status: "category", name: exact.name, categoryId: String(exact._id), matchedOn: "category" };

  const partial = pool.find((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()));
  if (partial) return { status: "category", name: partial.name, categoryId: String(partial._id), matchedOn: "category" };

  const noteHit = notes.find((n) => n.toLowerCase().includes(q));
  if (noteHit) return { status: "category", name: hint.trim(), categoryId: "", matchedOn: "note" };

  const scored = pool
    .map((c) => ({ name: c.name, score: simpleSimilarity(q, c.name.toLowerCase()) }))
    .sort((a, b) => b.score - a.score)
    .filter((item) => item.score > 0)
    .slice(0, 5)
    .map((item) => item.name);
  return { status: "not_found", closest: scored };
}

function simpleSimilarity(a: string, b: string) {
  const tokensA = a.split(/[^a-z0-9]+/).filter(Boolean);
  const tokensB = b.split(/[^a-z0-9]+/).filter(Boolean);
  let score = 0;
  for (const ta of tokensA) {
    if (tokensB.some((tb) => tb === ta || tb.startsWith(ta.slice(0, 3)) || ta.startsWith(tb.slice(0, 3)))) score += 2;
    else if (b.includes(ta)) score += 1;
  }
  return score;
}

export type QueryResult = { range: ReportRange; lines: string[]; matchNote: string };

export async function answerReportQuery(
  userId: string,
  intent: Extract<ReportIntent, { intent: "report" | "query" }>,
  today: string,
  weekStart: "saturday" | "sunday" | "monday",
): Promise<QueryResult | { error: string }> {
  const range = resolveReportRange(intent.range, today, weekStart);
  if (!range) return { error: "Could not resolve that date range. Try: today, yesterday, last week, last month, last 2 months, or December 2026." };

  const monthSpan = Math.round(
    (Number(range.dateTo.slice(0, 4)) - Number(range.dateFrom.slice(0, 4))) * 12 +
    (Number(range.dateTo.slice(5, 7)) - Number(range.dateFrom.slice(5, 7))) + 1,
  );
  if (intent.range.kind !== "all_time" && monthSpan > MAX_QUERY_MONTHS) {
    return { error: `That range is too large (max ${MAX_QUERY_MONTHS} months). Please narrow it down.` };
  }

  const typeFilter = intent.typeFilter && intent.typeFilter !== "both" ? intent.typeFilter : null;
  const categories = await Category.find({ userId }).select("name type").lean();
  const categoriesForMatch = categories.map((c) => ({ ...c, _id: String(c._id) }));

  let categoryIdFilter: string | undefined;
  let searchFilter: string | undefined;
  const matchNotes: string[] = [];

  const hint = (intent.category || intent.search || "").trim();
  if (hint) {
    const recentNotes = (await Transaction.find(buildScopedRangeMatch(userId, range.dateFrom, range.dateTo))
      .select("note")
      .limit(200)
      .lean()).map((t) => t.note || "").filter(Boolean);
    const match = matchCategoryOrNote(hint, categoriesForMatch, recentNotes, typeFilter ?? "both");
    if (match.status === "not_found") {
      const closest = match.closest.length
        ? ` Closest categories: ${match.closest.map(escapeTelegramText).join(", ")}.`
        : "";
      return { error: `No category or note matched "${escapeTelegramText(hint)}".${closest}` };
    }
    if (match.status === "category") {
      if (match.matchedOn === "category" && match.categoryId) categoryIdFilter = match.categoryId;
      else searchFilter = hint;
      matchNotes.push(`Matched ${match.matchedOn}: ${escapeTelegramText(match.matchedOn === "category" ? match.name : hint)}`);
    }
  }

  const baseMatch: Record<string, unknown> = {
    ...buildScopedRangeMatch(userId, range.dateFrom, range.dateTo),
  };
  if (typeFilter) baseMatch.type = typeFilter;
  if (categoryIdFilter) baseMatch.categoryId = mongoose.Types.ObjectId.createFromHexString(categoryIdFilter);
  if (searchFilter) baseMatch.note = { $regex: escapeRegex(searchFilter), $options: "i" };

  const detail = intent.detail || "summary";
  const groupBy = intent.groupBy || (monthSpan > 1 ? "month" : "category");

  const report = await aggregateScoped(userId, baseMatch, range.dateTo.slice(0, 7), {
    categoryLimit: MAX_TOP_CATEGORIES,
    largestLimit: detail === "top_expenses" ? Math.min(MAX_LIST_ITEMS, intent.listLimit ?? 5) : 3,
    includeBudgets: range.dateFrom.slice(0, 7) === range.dateTo.slice(0, 7),
  });

  if (intent.range.kind === "today" && typeFilter === "expense" && report.expense === 0) {
    return { range, lines: ["You have no expense today."], matchNote: matchNotes.join("; ") };
  }

  const lines: string[] = [
    `Range: ${range.dateFrom} to ${range.dateTo} (${escapeTelegramText(range.label)})`,
    ...matchNotes,
    `Income: ${formatPaisa(report.income)}`,
    `Expense: ${formatPaisa(report.expense)}`,
    `Net: ${formatPaisa(report.net)}`,
  ];

  {
    const denom = report.expense;
    lines.push("", "Top categories");
    if (!report.categoryTotals.length) lines.push("None");
    for (const item of report.categoryTotals) {
      const pct = denom ? (item.total / denom) * 100 : 0;
      lines.push(`${escapeTelegramText(item.name)}: ${formatPaisa(item.total)} (${pct.toFixed(1)}%)`);
    }
  }

  if (groupBy === "month" || (monthSpan > 1 && intent.range.kind !== "all_time")) {
    const monthly = await Transaction.aggregate([
      { $match: baseMatch },
      { $group: { _id: { month: { $substr: ["$txnDate", 0, 7] }, type: "$type" }, total: { $sum: "$amount" } } },
      { $sort: { "_id.month": 1 } },
    ]);
    const byMonth = new Map<string, { income: number; expense: number }>();
    for (const row of monthly as Array<{ _id: { month: string; type: "income" | "expense" }; total: number }>) {
      const entry = byMonth.get(row._id.month) ?? { income: 0, expense: 0 };
      entry[row._id.type] = row.total;
      byMonth.set(row._id.month, entry);
    }
    lines.push("", "By month");
    if (!byMonth.size) lines.push("None");
    for (const [month, values] of byMonth) {
      lines.push(`${month}: expense ${formatPaisa(values.expense)}, income ${formatPaisa(values.income)}, net ${formatPaisa(values.income - values.expense)}`);
    }
  }

  if (groupBy === "day" && monthSpan <= 1) {
    const daily = await Transaction.aggregate([
      { $match: baseMatch },
      { $group: { _id: { day: "$txnDate", type: "$type" }, total: { $sum: "$amount" } } },
      { $sort: { "_id.day": -1 } },
      { $limit: 20 },
    ]);
    lines.push("", "By day");
    if (!daily.length) lines.push("None");
    for (const row of daily as Array<{ _id: { day: string; type: "income" | "expense" }; total: number }>) {
      lines.push(`${row._id.day} ${row._id.type}: ${formatPaisa(row.total)}`);
    }
  }

  if (detail === "top_expenses") {
    lines.push("", "Biggest expenses");
    if (!report.largestExpenses.length) lines.push("None");
    for (const item of report.largestExpenses) {
      const note = item.note ? ` - ${escapeTelegramText(item.note)}` : "";
      lines.push(`${item.txnDate} ${escapeTelegramText(item.categoryName)}: ${formatPaisa(item.amount)}${note}`);
    }
  } else if (detail === "list") {
    const limit = Math.min(MAX_LIST_ITEMS, Math.max(1, intent.listLimit ?? 10));
    const txns = await Transaction.find(baseMatch)
      .populate("categoryId", "name")
      .sort({ txnDate: -1, createdAt: -1 })
      .limit(limit)
      .lean();
    lines.push("", `Transactions (${txns.length})`);
    if (!txns.length) lines.push("None");
    for (const t of txns) {
      const cat = (t.categoryId as unknown as { name?: string } | null)?.name ?? "Category";
      const note = t.note ? ` - ${escapeTelegramText(t.note)}` : "";
      lines.push(`${t.txnDate} ${escapeTelegramText(cat)}: ${formatPaisa(t.amount)}${note}`);
    }
  }

  if (report.budgets.length && (!typeFilter || typeFilter === "expense")) {
    lines.push("", "Budget status");
    for (const budget of report.budgets) {
      lines.push(`${escapeTelegramText(budget.name)}: ${formatPaisa(budget.spent)} / ${formatPaisa(budget.limit)}${budget.over ? " [OVER]" : ""}`);
    }
  }

  return { range, lines, matchNote: matchNotes.join("; ") };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
