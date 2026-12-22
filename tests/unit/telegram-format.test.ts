import { describe, expect, it } from "vitest";
import { formatSavedTransactions } from "@/lib/telegram-format";

describe("Telegram saved transaction confirmation", () => {
  it("formats multiple items with type icons, categories, notes, totals, and non-today dates", () => {
    const message = formatSavedTransactions([
      {
        amount: 85000,
        type: "expense",
        categoryName: "Groceries",
        txnDate: "2026-12-21",
        note: "Weekly shopping",
      },
      {
        amount: 500000,
        type: "income",
        categoryName: "Salary",
        txnDate: "2026-12-22",
        note: "December salary",
      },
    ], "2026-12-22");

    expect(message).toContain("💸");
    expect(message).toContain("৳850.00");
    expect(message).toContain("Groceries");
    expect(message).toContain("Weekly shopping");
    expect(message).toContain("21 Dec 2026");
    expect(message).toContain("💰");
    expect(message).toContain("৳5,000.00");
    expect(message).toContain("December salary");
    expect(message).toContain("Expenses: <b>৳850.00</b>");
    expect(message).toContain("Income: <b>৳5,000.00</b>");
  });

  it("omits the date for a transaction made today", () => {
    const message = formatSavedTransactions([
      {
        amount: 12550,
        type: "expense",
        categoryName: "Food & Drink",
        txnDate: "2026-12-22",
        note: "Tea",
      },
    ], "2026-12-22");

    expect(message).not.toContain("22 Dec 2026");
    expect(message).toContain("Food &amp; Drink");
  });
});
