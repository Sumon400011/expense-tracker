import "server-only";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { Transaction } from "@/models/Transaction";
import { transactionFiltersSchema } from "@/features/transactions/schema";
import { escapeRegex } from "@/lib/search";
import { escapeCsvFormula } from "@/lib/csv";

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireVerifiedSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = transactionFiltersSchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid filters" }, { status: 400 });
  }
  await connectDb();
  const filters = parsed.data;
  const query: Record<string, unknown> = {
    userId: mongoose.Types.ObjectId.createFromHexString(session.userId),
  };
  if (filters.type) query.type = filters.type;
  if (filters.categoryId) query.categoryId = filters.categoryId;
  if (filters.dateFrom || filters.dateTo) {
    query.txnDate = {};
    if (filters.dateFrom) (query.txnDate as Record<string, string>).$gte = filters.dateFrom;
    if (filters.dateTo) (query.txnDate as Record<string, string>).$lte = filters.dateTo;
  }
  if (filters.search) query.note = { $regex: escapeRegex(filters.search), $options: "i" };
  const sortMap = {
    "txnDate-desc": { txnDate: -1, createdAt: -1 },
    "txnDate-asc": { txnDate: 1, createdAt: 1 },
    "amount-desc": { amount: -1 },
    "amount-asc": { amount: 1 },
  } as const;
  const transactions = await Transaction.find(query)
    .populate("categoryId", "name")
    .sort(sortMap[filters.sort ?? "txnDate-desc"])
    .lean();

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

  return new NextResponse(`\ufeff${rows.join("\r\n")}`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="transactions.csv"',
      "Cache-Control": "no-store",
    },
  });
}
