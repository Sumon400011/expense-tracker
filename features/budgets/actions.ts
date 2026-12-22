"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { monthBefore } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";
import { copyBudgetSchema, upsertBudgetSchema } from "@/features/budgets/schema";

export type BudgetActionState = { ok: boolean; message: string };

export async function upsertBudgetAction(
  _previous: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = upsertBudgetSchema.safeParse({
    id: formData.get("id") || undefined,
    categoryId: formData.get("categoryId"),
    month: formData.get("month"),
    amount: formData.get("amount"),
  });
  if (!parsed.success) return { ok: false, message: "Please check the budget details." };
  let amount: number;
  try {
    amount = parseMoneyInput(parsed.data.amount);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Invalid amount." };
  }
  await connectDb();
  const category = await Category.findOne({
    _id: parsed.data.categoryId,
    userId,
    type: "expense",
  });
  if (!category) return { ok: false, message: "Choose an expense category." };

  if (parsed.data.id) {
    const result = await Budget.updateOne(
      { _id: parsed.data.id, userId, categoryId: parsed.data.categoryId, month: parsed.data.month },
      { $set: { amount } },
    );
    if (result.matchedCount !== 1) return { ok: false, message: "Budget not found." };
  } else {
    await Budget.updateOne(
      { userId, categoryId: parsed.data.categoryId, month: parsed.data.month },
      { $setOnInsert: { userId, categoryId: parsed.data.categoryId, month: parsed.data.month }, $set: { amount } },
      { upsert: true },
    );
  }
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  return { ok: true, message: "Budget saved." };
}

export async function deleteBudgetAction(
  _previous: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const { userId } = await requireVerifiedSession();
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) {
    return { ok: false, message: "Invalid budget." };
  }
  await connectDb();
  const result = await Budget.deleteOne({ _id: id, userId });
  if (result.deletedCount !== 1) return { ok: false, message: "Budget not found." };
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  return { ok: true, message: "Budget deleted." };
}

export async function copyBudgetsAction(
  _previous: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const { userId } = await requireVerifiedSession();
  const toMonth = String(formData.get("toMonth") ?? "");
  const fromMonth = monthBefore(toMonth);
  const parsed = copyBudgetSchema.safeParse({ fromMonth, toMonth });
  if (!parsed.success) return { ok: false, message: "Choose a valid month." };
  await connectDb();
  const sourceBudgets = await Budget.find({
    userId,
    month: parsed.data.fromMonth,
  }).lean();
  let copied = 0;
  for (const budget of sourceBudgets) {
    const result = await Budget.updateOne(
      { userId, categoryId: budget.categoryId, month: parsed.data.toMonth },
      { $setOnInsert: { userId, categoryId: budget.categoryId, month: parsed.data.toMonth, amount: budget.amount } },
      { upsert: true },
    );
    if (result.upsertedCount === 1) copied += 1;
  }
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: copied ? `${copied} budget(s) copied. Existing budgets were not overwritten.` : "No new budgets to copy.",
  };
}
