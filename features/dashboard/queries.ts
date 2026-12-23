import "server-only";
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { calculateRunningBalance } from "@/lib/money";
import { requireVerifiedSession } from "@/lib/session";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";

export async function getDashboard(month: string, dateFrom?: string, dateTo?: string) {
  const { userId, user } = await requireVerifiedSession();
  await connectDb();
  const objectId = mongoose.Types.ObjectId.createFromHexString(userId);
  const monthMatch = { userId: objectId, txnDate: { $regex: `^${month}-` } };

  const [monthTotals, categoryTotals, trendRows, recent, balanceTotals, budgets, rangeTotals] =
    await Promise.all([
      Transaction.aggregate([
        { $match: monthMatch },
        { $group: { _id: "$type", total: { $sum: "$amount" } } },
      ]),
      Transaction.aggregate([
        { $match: { userId: objectId, txnDate: { $regex: `^${month}-` }, type: "expense" } },
        { $group: { _id: "$categoryId", total: { $sum: "$amount" } } },
      ]),
      Transaction.aggregate([
        { $match: { userId: objectId, txnDate: { $gte: sixMonthsAgo(month), $lte: `${month}-31` } } },
        { $group: { _id: { month: { $substr: ["$txnDate", 0, 7] }, type: "$type" }, total: { $sum: "$amount" } } },
        { $sort: { "_id.month": 1 } },
      ]),
      Transaction.find({ userId })
        .populate("categoryId", "name type color")
        .sort({ txnDate: -1, createdAt: -1 })
        .limit(8)
        .lean(),
      Transaction.aggregate([
        { $match: { userId: objectId } },
        { $group: { _id: "$type", total: { $sum: "$amount" } } },
      ]),
      Budget.find({ userId, month }).populate("categoryId", "name color").lean(),
      dateFrom && dateTo
        ? Transaction.aggregate([
            { $match: { userId: objectId, txnDate: { $gte: dateFrom, $lte: dateTo } } },
            { $group: { _id: "$type", total: { $sum: "$amount" } } },
          ])
        : Promise.resolve([]),
    ]);

  const categoryIds = categoryTotals.map((row) => row._id).filter(Boolean);
  const categories = categoryIds.length
    ? await Category.find({ _id: { $in: categoryIds }, userId }).lean()
    : [];
  const categoryMap = new Map(categories.map((category) => [String(category._id), category]));

  const income = monthTotals.find((row) => row._id === "income")?.total ?? 0;
  const expense = monthTotals.find((row) => row._id === "expense")?.total ?? 0;
  const totalAll = calculateRunningBalance(
    Number(user.openingBalance),
    balanceTotals.find((row) => row._id === "income")?.total ?? 0,
    balanceTotals.find((row) => row._id === "expense")?.total ?? 0,
  );

  const monthTrend = buildTrendRows(trendRows, month);
  const budgetCategoryIds = budgets
    .map((budget) => budget.categoryId ? String((budget.categoryId as unknown as { _id: unknown })._id) : null)
    .filter((id): id is string => Boolean(id));
  const spentByBudget = await Transaction.aggregate([
    { $match: { userId: objectId, txnDate: { $regex: `^${month}-` }, type: "expense", categoryId: { $in: budgetCategoryIds.map((id) => mongoose.Types.ObjectId.createFromHexString(id)) } } },
    { $group: { _id: "$categoryId", spent: { $sum: "$amount" } } },
  ]);
  const spentMap = new Map(spentByBudget.map((row) => [String(row._id), row.spent as number]));
  const budgetAlerts = budgets.map((budget) => {
    const categoryId = budget.categoryId
      ? String((budget.categoryId as unknown as { _id: unknown })._id)
      : "";
    const spent = spentMap.get(categoryId) ?? 0;
    const ratio = budget.amount ? spent / budget.amount : 0;
    return {
      name: (budget.categoryId as unknown as { name?: string } | null)?.name ?? "Category",
      spent,
      amount: budget.amount,
      ratio,
    };
  }).filter((budget) => budget.ratio >= 0.8);

  return {
    income,
    expense,
    net: income - expense,
    runningBalance: totalAll,
    categoryTotals: categoryTotals.map((row) => ({
      name: categoryMap.get(String(row._id))?.name ?? "Category",
      color: categoryMap.get(String(row._id))?.color ?? "#64748b",
      total: row.total,
    })),
    monthTrend,
    recent,
    budgetAlerts,
    rangeIncome: rangeTotals.find((row) => row._id === "income")?.total ?? 0,
    rangeExpense: rangeTotals.find((row) => row._id === "expense")?.total ?? 0,
  };
}

function sixMonthsAgo(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 6, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function buildTrendRows(
  rows: Array<{ _id: { month: string; type: "income" | "expense" }; total: number }>,
  endMonth: string,
) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const [year, monthNumber] = endMonth.split("-").map(Number);
    const date = new Date(Date.UTC(year, monthNumber - 6 + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  return months.map((month) => ({
    month,
    income: rows.find((row) => row._id.month === month && row._id.type === "income")?.total ?? 0,
    expense: rows.find((row) => row._id.month === month && row._id.type === "expense")?.total ?? 0,
  }));
}
