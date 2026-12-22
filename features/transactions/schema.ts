import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const createTransactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  categoryId: objectIdSchema,
  amount: z.string(),
  txnDate: dateSchema,
  note: z.string().trim().max(500).default(""),
});

export const updateTransactionSchema = z.object({
  id: objectIdSchema,
  type: z.enum(["income", "expense"]),
  categoryId: objectIdSchema,
  amount: z.string(),
  txnDate: dateSchema,
  note: z.string().trim().max(500).default(""),
});

export const deleteTransactionSchema = z.object({
  id: objectIdSchema,
});

export const transactionFiltersSchema = z.object({
  dateFrom: dateSchema.optional().or(z.literal("")),
  dateTo: dateSchema.optional().or(z.literal("")),
  type: z.enum(["income", "expense"]).optional().or(z.literal("")),
  categoryId: objectIdSchema.optional().or(z.literal("")),
  search: z.string().trim().max(100).optional().or(z.literal("")),
  sort: z.enum(["txnDate-desc", "txnDate-asc", "amount-desc", "amount-asc"]).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(50).optional().default(10),
}).superRefine((value, ctx) => {
  if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
    ctx.addIssue({ code: "custom", message: "Date from must be before date to." });
  }
});
