"use server";

import "server-only";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import {
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
} from "@/features/categories/schema";

export type CategoryActionState = { ok: boolean; message: string };

export async function createCategoryAction(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = createCategorySchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    color: formData.get("color"),
  });
  if (!parsed.success) return { ok: false, message: "Please check the category details." };
  await connectDb();
  try {
    await Category.create({ ...parsed.data, userId });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      return { ok: false, message: "A category with that name and type already exists." };
    }
    throw error;
  }
  revalidatePath("/categories");
  return { ok: true, message: "Category created." };
}

export async function updateCategoryAction(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = updateCategorySchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    color: formData.get("color"),
  });
  if (!parsed.success) return { ok: false, message: "Please check the category details." };
  await connectDb();
  const result = await Category.updateOne(
    { _id: parsed.data.id, userId },
    { $set: { name: parsed.data.name, color: parsed.data.color } },
  );
  if (result.matchedCount !== 1) return { ok: false, message: "Category not found." };
  revalidatePath("/categories");
  return { ok: true, message: "Category updated." };
}

export async function deleteCategoryAction(
  _previous: CategoryActionState,
  formData: FormData,
): Promise<CategoryActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = deleteCategorySchema.safeParse({
    id: formData.get("id"),
    replacementId: formData.get("replacementId"),
  });
  if (!parsed.success) return { ok: false, message: "Choose a replacement category." };
  if (parsed.data.id === parsed.data.replacementId) {
    return { ok: false, message: "Choose a different replacement category." };
  }

  await connectDb();
  const mongoSession = await mongoose.startSession();
  try {
    await mongoSession.withTransaction(async () => {
      const [source, replacement] = await Promise.all([
        Category.findOne({ _id: parsed.data.id, userId }).session(mongoSession),
        Category.findOne({ _id: parsed.data.replacementId, userId }).session(mongoSession),
      ]);
      if (!source || !replacement) throw new Error("NOT_FOUND");
      if (source.type !== replacement.type) throw new Error("TYPE_MISMATCH");

      await Transaction.updateMany(
        { userId, categoryId: source._id },
        { $set: { categoryId: replacement._id } },
        { session: mongoSession },
      );

      const sourceBudgets = await Budget.find(
        { userId, categoryId: source._id },
      ).session(mongoSession);
      for (const sourceBudget of sourceBudgets) {
        const existing = await Budget.findOne(
          { userId, categoryId: replacement._id, month: sourceBudget.month },
        ).session(mongoSession);
        if (existing) {
          await Budget.updateOne(
            { _id: existing._id },
            { $inc: { amount: sourceBudget.amount } },
            { session: mongoSession },
          );
          await Budget.deleteOne(
            { _id: sourceBudget._id },
            { session: mongoSession },
          );
        } else {
          await Budget.updateOne(
            { _id: sourceBudget._id },
            { $set: { categoryId: replacement._id } },
            { session: mongoSession },
          );
        }
      }
      await Category.deleteOne({ _id: source._id, userId }, { session: mongoSession });
    });
  } catch (error) {
    await mongoSession.endSession();
    if (error instanceof Error && error.message === "TYPE_MISMATCH") {
      return { ok: false, message: "The replacement must be the same category type." };
    }
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return { ok: false, message: "One of the categories was not found." };
    }
    throw error;
  }
  await mongoSession.endSession();
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  return { ok: true, message: "Category deleted and resources reassigned." };
}
