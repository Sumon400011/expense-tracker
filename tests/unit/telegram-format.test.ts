import { describe, expect, it } from "vitest";
import { formatSavedTransactions } from "@/lib/telegram-format";
import {
  buildScopedRangeMatch,
  calculateReportTotals,
  formatReport,
  parseReportRange,
  splitTelegramText,
} from "@/lib/telegram-report";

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

describe("Telegram reporting", () => {
  it("parses today, month, last month, explicit month, custom range, and December", () => {
    expect(parseReportRange("today", "2026-12-24")).toEqual({
      dateFrom: "2026-12-24",
      dateTo: "2026-12-24",
      label: "Today",
    });
    expect(parseReportRange("2026-12", "2026-12-24")?.dateTo).toBe("2026-12-31");
    expect(parseReportRange("last-month", "2026-12-24")?.dateFrom).toBe("2026-11-01");
    expect(parseReportRange("2026-12-01..2026-12-24", "2026-12-24")).toMatchObject({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-24",
    });
    expect(parseReportRange("report for December", "2026-12-24")?.dateFrom).toBe("2026-12-01");
  });

  it("matches web totals and formats report values", () => {
    const totals = calculateReportTotals([
      { _id: "income", total: 500000 },
      { _id: "expense", total: 125000 },
    ]);
    expect(totals).toEqual({ income: 500000, expense: 125000, net: 375000 });

    const chunks = formatReport("December", {
      ...totals,
      categoryTotals: [{ name: "Food & Drink", color: "#000000", total: 50000 }],
      largestExpenses: [],
      budgets: [{ name: "Food", spent: 150000, limit: 100000, over: true }],
    });
    expect(chunks.join("\n")).toContain("৳1,250.00");
    expect(chunks.join("\n")).toContain("40.0%");
    expect(chunks.join("\n")).toContain("OVER");
  });

  it("scopes range queries to the linked user and splits long replies", () => {
    const match = buildScopedRangeMatch("507f1f77bcf86cd799439011", "2026-12-01", "2026-12-31");
    expect(String(match.userId)).toBe("507f1f77bcf86cd799439011");
    expect(match.txnDate).toEqual({ $gte: "2026-12-01", $lte: "2026-12-31" });
    expect(splitTelegramText("x".repeat(5000), 4096)).toHaveLength(2);
  });
});
