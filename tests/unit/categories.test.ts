import { describe, expect, it } from "vitest";
import {
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
} from "@/features/categories/schema";

describe("category schemas", () => {
  it("validates category creation", () => {
    expect(createCategorySchema.safeParse({
      name: "Groceries",
      type: "expense",
      color: "#dc3545",
    }).success).toBe(true);
  });

  it("rejects invalid category colors", () => {
    expect(createCategorySchema.safeParse({
      name: "Groceries",
      type: "expense",
      color: "red",
    }).success).toBe(false);
  });

  it("validates updates and deletions with ObjectIds", () => {
    const id = "507f1f77bcf86cd799439011";
    expect(updateCategorySchema.safeParse({ id, name: "Food", color: "#123456" }).success).toBe(true);
    expect(deleteCategorySchema.safeParse({ id, replacementId: "$ne" }).success).toBe(false);
  });
});
