import { z } from "zod";

export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const dashboardSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
}).refine((value) => !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo, {
  message: "Date from must be before date to.",
});
