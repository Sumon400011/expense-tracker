import { describe, expect, it } from "vitest";
import {
  createTransactionSchema,
  transactionFiltersSchema,
} from "@/features/transactions/schema";
import { parseMoneyInput } from "@/lib/money";
import { escapeRegex } from "@/lib/search";

describe("transaction validation", () => {
  it("validates a transaction and converts money to paisa", () => {
    const parsed = createTransactionSchema.safeParse({
      type: "expense",
      categoryId: "507f1f77bcf86cd799439011",
      amount: "125.50",
      txnDate: "2026-12-21",
      note: "Groceries",
    });
    expect(parsed.success).toBe(true);
    expect(parseMoneyInput("125.50")).toBe(12550);
  });

  it("rejects invalid category ObjectIds and query ranges", () => {
    expect(createTransactionSchema.safeParse({
      type: "expense",
      categoryId: "$where",
      amount: "10",
      txnDate: "2026-12-21",
    }).success).toBe(false);
    expect(transactionFiltersSchema.safeParse({
      dateFrom: "2026-12-31",
      dateTo: "2026-12-01",
    }).success).toBe(false);
  });

  it("escapes regex metacharacters", () => {
    expect(escapeRegex("a.*+b")).toBe("a\\.\\*\\+b");
  });
});
