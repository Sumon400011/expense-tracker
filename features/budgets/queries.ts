import "server-only";
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";

export async function getBudgetPage(month: string) {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  const [budgets, categories, spendingRows] = await Promise.all([
    Budget.find({ userId, month }).populate("categoryId", "name color type").lean(),
    Category.find({ userId, type: "expense" }).sort({ name: 1 }).lean(),
    Transaction.aggregate([
      { $match: { userId: mongoose.Types.ObjectId.createFromHexString(userId), txnDate: { $regex: `^${month}-` }, type: "expense" } },
      { $group: { _id: "$categoryId", spent: { $sum: "$amount" } } },
    ]),
  ]);
  const spending = new Map(
    spendingRows.map((row) => [String(row._id), row.spent as number]),
  );
  return {
    budgets: budgets.map((budget) => ({
      ...budget,
      spent: budget.categoryId ? spending.get(String((budget.categoryId as unknown as { _id: unknown })._id)) ?? 0 : 0,
    })),
    categories,
  };
}
