"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { parseMoneyInput } from "@/lib/money";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";
import {
  createTransactionSchema,
  deleteTransactionSchema,
  updateTransactionSchema,
} from "@/features/transactions/schema";

export type TransactionActionState = { ok: boolean; message: string };

function isValidDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function verifyCategory(userId: string, categoryId: string, type: "income" | "expense") {
  await connectDb();
  return Category.findOne({ _id: categoryId, userId, type });
}

export async function createTransactionAction(
  _previous: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = createTransactionSchema.safeParse({
    type: formData.get("type"),
    categoryId: formData.get("categoryId"),
    amount: formData.get("amount"),
    txnDate: formData.get("txnDate"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, message: "Please check the transaction details." };
  if (!isValidDate(parsed.data.txnDate)) {
    return { ok: false, message: "Enter a valid transaction date." };
  }
  let amount: number;
  try {
    amount = parseMoneyInput(parsed.data.amount);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Invalid amount." };
  }
  await connectDb();
  const category = await verifyCategory(userId, parsed.data.categoryId, parsed.data.type);
  if (!category) return { ok: false, message: "Choose a category that matches this transaction type." };
  await Transaction.create({ ...parsed.data, amount, userId });
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return { ok: true, message: "Transaction created." };
}

export async function updateTransactionAction(
  _previous: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = updateTransactionSchema.safeParse({
    id: formData.get("id"),
    type: formData.get("type"),
    categoryId: formData.get("categoryId"),
    amount: formData.get("amount"),
    txnDate: formData.get("txnDate"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, message: "Please check the transaction details." };
  if (!isValidDate(parsed.data.txnDate)) {
    return { ok: false, message: "Enter a valid transaction date." };
  }
  let amount: number;
  try {
    amount = parseMoneyInput(parsed.data.amount);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Invalid amount." };
  }
  await connectDb();
  const category = await verifyCategory(userId, parsed.data.categoryId, parsed.data.type);
  if (!category) return { ok: false, message: "Choose a category that matches this transaction type." };
  const result = await Transaction.updateOne(
    { _id: parsed.data.id, userId },
    {
      $set: {
        type: parsed.data.type,
        categoryId: parsed.data.categoryId,
        amount,
        txnDate: parsed.data.txnDate,
        note: parsed.data.note,
      },
    },
  );
  if (result.matchedCount !== 1) return { ok: false, message: "Transaction not found." };
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return { ok: true, message: "Transaction updated." };
}

export async function deleteTransactionAction(
  _previous: TransactionActionState,
  formData: FormData,
): Promise<TransactionActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = deleteTransactionSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, message: "Invalid transaction." };
  await connectDb();
  const result = await Transaction.deleteOne({ _id: parsed.data.id, userId });
  if (result.deletedCount !== 1) return { ok: false, message: "Transaction not found." };
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return { ok: true, message: "Transaction deleted." };
}
