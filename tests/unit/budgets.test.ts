import { describe, expect, it } from "vitest";
import { copyBudgetSchema, upsertBudgetSchema } from "@/features/budgets/schema";
import { monthBefore } from "@/lib/dates";

describe("budget validation", () => {
  it("validates monthly budget input", () => {
    expect(upsertBudgetSchema.safeParse({
      categoryId: "507f1f77bcf86cd799439011",
      month: "2026-12",
      amount: "100.50",
    }).success).toBe(true);
  });

  it("rejects invalid month and ObjectId", () => {
    expect(upsertBudgetSchema.safeParse({
      categoryId: "$ne",
      month: "December",
      amount: "100",
    }).success).toBe(false);
  });

  it("copies the immediately previous month", () => {
    expect(monthBefore("2026-12")).toBe("2026-11");
    expect(monthBefore("2026-01")).toBe("2025-12");
  });

  it("validates copy months", () => {
    expect(copyBudgetSchema.safeParse({
      fromMonth: "2026-11",
      toMonth: "2026-12",
    }).success).toBe(true);
  });
});
