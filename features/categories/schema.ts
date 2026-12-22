import { z } from "zod";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["income", "expense"]),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export const updateCategorySchema = z.object({
  id: objectIdSchema,
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export const deleteCategorySchema = z.object({
  id: objectIdSchema,
  replacementId: objectIdSchema,
});
