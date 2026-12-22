import "server-only";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { Transaction } from "@/models/Transaction";
import { Category } from "@/models/Category";
import { transactionFiltersSchema } from "@/features/transactions/schema";
import { escapeRegex } from "@/lib/search";

export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

export async function getTransactionCategories() {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  return Category.find({ userId }).sort({ type: 1, name: 1 }).lean();
}

export async function getTransactions(input: Record<string, unknown>) {
  const parsed = transactionFiltersSchema.safeParse(input);
  if (!parsed.success) throw new Error("INVALID_FILTERS");
  const { userId } = await requireVerifiedSession();
  await connectDb();
  const filters = parsed.data;
  const query: Record<string, unknown> = { userId };
  if (filters.type) query.type = filters.type;
  if (filters.categoryId) query.categoryId = filters.categoryId;
  if (filters.dateFrom || filters.dateTo) {
    query.txnDate = {};
    if (filters.dateFrom) (query.txnDate as Record<string, string>).$gte = filters.dateFrom;
    if (filters.dateTo) (query.txnDate as Record<string, string>).$lte = filters.dateTo;
  }
  if (filters.search) {
    query.note = { $regex: escapeRegex(filters.search), $options: "i" };
  }

  const sortMap = {
    "txnDate-desc": { txnDate: -1, createdAt: -1 },
    "txnDate-asc": { txnDate: 1, createdAt: 1 },
    "amount-desc": { amount: -1 },
    "amount-asc": { amount: 1 },
  } as const;

  const sort = sortMap[filters.sort ?? "txnDate-desc"];
  const skip = (filters.page - 1) * filters.pageSize;
  const [transactions, total] = await Promise.all([
    Transaction.find(query)
      .populate("categoryId", "name type color")
      .sort(sort)
      .skip(skip)
      .limit(filters.pageSize)
      .lean(),
    Transaction.countDocuments(query),
  ]);
  return {
    transactions,
    filters,
    total,
    pageCount: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}
