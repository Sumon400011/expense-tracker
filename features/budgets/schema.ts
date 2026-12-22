import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const budgetMonthSchema = z.string().regex(/^\d{4}-\d{2}$/);

export const upsertBudgetSchema = z.object({
  id: objectIdSchema.optional(),
  categoryId: objectIdSchema,
  month: budgetMonthSchema,
  amount: z.string(),
});

export const copyBudgetSchema = z.object({
  fromMonth: budgetMonthSchema,
  toMonth: budgetMonthSchema,
});
