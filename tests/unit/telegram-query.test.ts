import { beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { resolveReportRange, aggregateUserRange, parseReportRange, escapeTelegramText, splitTelegramText } from "@/lib/telegram-report";
import { answerReportQuery, matchCategoryOrNote, MAX_QUERY_MONTHS } from "@/lib/telegram-query";
import type { ReportIntent } from "@/lib/telegram-report";
import type { FakeBudget, FakeCategory, FakeTxn } from "../helpers/fake-db";

const store = vi.hoisted(() => ({
  txns: [] as FakeTxn[],
  categories: [] as FakeCategory[],
  budgets: [] as FakeBudget[],
}));

vi.mock("@/models/Transaction", async () => {
  const { fakeAggregate, fakeFind } = await import("../helpers/fake-db");
  return {
    Transaction: {
      aggregate: (pipeline: Array<Record<string, unknown>>) => fakeAggregate(store.txns as unknown as Array<Record<string, unknown>>, pipeline),
      find: (query: Record<string, unknown>) => fakeFind(store.txns as unknown as Array<Record<string, unknown>>, query, store.categories),
    },
  };
});

vi.mock("@/models/Category", async () => {
  const { fakeFind } = await import("../helpers/fake-db");
  return {
    Category: {
      find: (query: Record<string, unknown>) => fakeFind(store.categories as unknown as Array<Record<string, unknown>>, query, store.categories),
    },
  };
});

vi.mock("@/models/Budget", async () => {
  const { fakeFind } = await import("../helpers/fake-db");
  return {
    Budget: {
      find: (query: Record<string, unknown>) => fakeFind(store.budgets as unknown as Array<Record<string, unknown>>, query, store.categories),
    },
  };
});

const USER = "507f1f77bcf86cd799439011";
const OTHER_USER = "507f1f77bcf86cd799439012";
const FOOD = "507f1f77bcf86cd799439021";
const SHOP = "507f1f77bcf86cd799439022";
const SALARY = "507f1f77bcf86cd799439023";

function seed() {
  store.categories = [
    { _id: FOOD, userId: USER, name: "Food & Drink", type: "expense", color: "#f00" },
    { _id: SHOP, userId: USER, name: "Shopping", type: "expense", color: "#0f0" },
    { _id: SALARY, userId: USER, name: "Salary", type: "income", color: "#00f" },
  ];
  store.budgets = [{ _id: "b1", userId: USER, categoryId: FOOD, month: "2026-12", amount: 2000 }];
  store.txns = [
    { _id: "t1", userId: USER, categoryId: FOOD, type: "expense", amount: 5000, txnDate: "2026-11-15", note: "mamar dokan groceries" },
    { _id: "t2", userId: USER, categoryId: FOOD, type: "expense", amount: 3000, txnDate: "2026-12-01", note: "mamar dokan tea" },
    { _id: "t3", userId: USER, categoryId: SHOP, type: "expense", amount: 2000, txnDate: "2026-12-05", note: "shoes" },
    { _id: "t4", userId: USER, categoryId: SALARY, type: "income", amount: 50000, txnDate: "2026-12-02", note: "December salary" },
    { _id: "t5", userId: OTHER_USER, categoryId: FOOD, type: "expense", amount: 999999, txnDate: "2026-12-03", note: "mamar dokan other user" },
  ];
}

function query(partial: Partial<Extract<ReportIntent, { intent: "report" | "query" }>>): Extract<ReportIntent, { intent: "report" | "query" }> {
  return { intent: "query", range: { kind: "this_month" }, typeFilter: "both", ...partial } as Extract<ReportIntent, { intent: "report" | "query" }>;
}

describe("resolved date ranges", () => {
  it("resolves all range kinds from Asia/Dhaka date with configurable week start", () => {
    const today = "2026-12-24";
    expect(resolveReportRange({ kind: "today" }, today)).toEqual({ dateFrom: today, dateTo: today, label: "Today" });
    expect(resolveReportRange({ kind: "yesterday" }, today)).toEqual({ dateFrom: "2026-12-23", dateTo: "2026-12-23", label: "Yesterday" });
    expect(resolveReportRange({ kind: "this_month" }, today)).toEqual({ dateFrom: "2026-12-01", dateTo: "2026-12-31", label: "This month" });
    expect(resolveReportRange({ kind: "last_month" }, today)).toEqual({ dateFrom: "2026-11-01", dateTo: "2026-11-30", label: "Last month" });
    expect(resolveReportRange({ kind: "this_year" }, today)).toEqual({ dateFrom: "2026-01-01", dateTo: "2026-12-31", label: "This year (2026)" });
    expect(resolveReportRange({ kind: "last_year" }, today)).toEqual({ dateFrom: "2025-01-01", dateTo: "2025-12-31", label: "Last year (2025)" });
    expect(resolveReportRange({ kind: "month", month: "2026-02" }, today)).toEqual({ dateFrom: "2026-02-01", dateTo: "2026-02-28", label: "2026-02" });
    expect(resolveReportRange({ kind: "custom", from: "2026-01", to: "2026-07" }, today)).toEqual({ dateFrom: "2026-01-01", dateTo: "2026-07-31", label: "2026-01-01 to 2026-07-31" });
    expect(resolveReportRange({ kind: "custom", from: "2026-12-01", to: "2026-12-24" }, today)).toEqual({ dateFrom: "2026-12-01", dateTo: "2026-12-24", label: "2026-12-01 to 2026-12-24" });
  });

  it("handles leap years and ranges across years", () => {
    expect(resolveReportRange({ kind: "month", month: "2024-02" }, "2024-03-01")?.dateTo).toBe("2024-02-29");
    expect(resolveReportRange({ kind: "last_n_months", n: 2 }, "2026-01-15")).toEqual({
      dateFrom: "2025-11-01", dateTo: "2025-12-31", label: "Last 2 months",
    });
    expect(resolveReportRange({ kind: "last_n_months", n: 3 }, "2026-12-24")).toEqual({
      dateFrom: "2026-09-01", dateTo: "2026-11-30", label: "Last 3 months",
    });
    expect(resolveReportRange({ kind: "custom", from: "2025-11", to: "2026-02" }, "2026-12-24")).toEqual({
      dateFrom: "2025-11-01", dateTo: "2026-02-28", label: "2025-11-01 to 2026-02-28",
    });
  });

  it("starts the week on the configured day (default saturday)", () => {
    // 2026-12-24 is Thursday; Saturday week start = 2026-12-19
    expect(resolveReportRange({ kind: "this_week" }, "2026-12-24", "saturday")).toEqual({
      dateFrom: "2026-12-19", dateTo: "2026-12-24", label: "This week",
    });
    expect(resolveReportRange({ kind: "this_week" }, "2026-12-24", "sunday")).toEqual({
      dateFrom: "2026-12-20", dateTo: "2026-12-24", label: "This week",
    });
    expect(resolveReportRange({ kind: "this_week" }, "2026-12-24", "monday")).toEqual({
      dateFrom: "2026-12-21", dateTo: "2026-12-24", label: "This week",
    });
    expect(resolveReportRange({ kind: "last_week" }, "2026-12-24", "saturday")).toEqual({
      dateFrom: "2026-12-12", dateTo: "2026-12-18", label: "Last week",
    });
    expect(parseReportRange("this week", "2026-12-24")?.dateFrom).toBe("2026-12-19");
    expect(parseReportRange("last 2 months", "2026-12-24")?.dateFrom).toBe("2026-10-01");
  });

  it("rejects invalid custom ranges and caps last_n_months", () => {
    expect(resolveReportRange({ kind: "custom", from: "2026-07", to: "2026-01" }, "2026-12-24")).toBeNull();
    expect(resolveReportRange({ kind: "custom", from: "2026-02-30", to: "2026-03-01" }, "2026-12-24")).toBeNull();
    expect(resolveReportRange({ kind: "month", month: "2026-13" }, "2026-12-24")).toBeNull();
    expect(resolveReportRange({ kind: "last_n_months", n: 999 }, "2026-12-24")?.dateFrom).toBe("2024-12-01");
  });
});

describe("report and query answers", () => {
  beforeEach(seed);

  it("matches the dashboard totals for the same range and scopes by userId", async () => {
    const range = { dateFrom: "2026-12-01", dateTo: "2026-12-31", label: "December" };
    const dashboard = await aggregateUserRange(USER, range);
    const result = await answerReportQuery(USER, query({ range: { kind: "month", month: "2026-12" } }), "2026-12-24", "saturday");
    expect(result).not.toHaveProperty("error");
    if ("error" in result) return;
    const reply = result.lines.join("\n");
    expect(reply).toContain(`Income: \u09F3${(dashboard.income / 100).toFixed(2)}`);
    expect(reply).toContain(`Expense: \u09F3${(dashboard.expense / 100).toFixed(2)}`);
    expect(reply).toContain(`Net: \u09F3${(dashboard.net / 100).toFixed(2)}`);
    expect(reply).toContain("Range: 2026-12-01 to 2026-12-31");
    expect(reply).toContain("Food &amp; Drink: \u09F330.00");
    expect(reply).toContain("Food &amp; Drink: \u09F330.00 / \u09F320.00 [OVER]");
    expect(reply).not.toContain("9999");
    expect(reply).not.toContain("other user");
  });

  it("matches shop names in notes, says what matched, and never includes another user's data", async () => {
    const result = await answerReportQuery(
      USER,
      query({ range: { kind: "this_month" }, typeFilter: "expense", search: "mamar dokan" }),
      "2026-12-24",
      "saturday",
    );
    expect(result).not.toHaveProperty("error");
    if ("error" in result) return;
    const reply = result.lines.join("\n");
    expect(reply).toContain("Matched note: mamar dokan");
    expect(reply).toContain("Expense: \u09F330.00");
    expect(reply).not.toContain("5000.00");
    expect(result.lines[0]).toContain("2026-12-01 to 2026-12-31");
  });

  it("returns a clear empty expense result for today", async () => {
    const result = await answerReportQuery(
      USER,
      query({ range: { kind: "today" }, typeFilter: "expense" }),
      "2026-12-24",
      "saturday",
    );
    expect(result).not.toHaveProperty("error");
    if ("error" in result) return;
    expect(result.lines).toEqual(["You have no expense today."]);
  });

  it("matches categories case-insensitively before notes", async () => {
    const result = await answerReportQuery(
      USER,
      query({ range: { kind: "last_week" }, typeFilter: "expense", category: "FOOD" }),
      "2026-12-24",
      "saturday",
    );
    expect(result).not.toHaveProperty("error");
    if ("error" in result) return;
    expect(result.lines.join("\n")).toContain("Matched category: Food &amp; Drink");
  });

  it("reports closest categories when nothing matches", async () => {
    const result = await answerReportQuery(
      USER,
      query({ typeFilter: "expense", category: "zzz unknown" }),
      "2026-12-24",
      "saturday",
    );
    expect(result).toHaveProperty("error");
    if (!("error" in result)) return;
    expect(result.error).toContain("No category or note matched");
  });

  it("produces month-by-month lines for multi-month ranges", async () => {
    const result = await answerReportQuery(
      USER,
      query({ intent: "report", range: { kind: "last_n_months", n: 2 }, groupBy: "month", detail: "summary" }),
      "2026-12-24",
      "saturday",
    );
    expect(result).not.toHaveProperty("error");
    if ("error" in result) return;
    const reply = result.lines.join("\n");
    expect(reply).toContain("Range: 2026-10-01 to 2026-11-30");
    expect(reply).toContain("By month");
    expect(reply).toContain("2026-11: expense \u09F350.00, income \u09F30.00, net \u09F3-50.00");
    expect(reply).toContain("Food &amp; Drink: \u09F350.00 (100.0%)");
  });

  it("supports top expenses, list, and budget status details", async () => {
    const top = await answerReportQuery(USER, query({ detail: "top_expenses", listLimit: 2 }), "2026-12-24", "saturday");
    expect(top).not.toHaveProperty("error");
    if ("error" in top) return;
    expect(top.lines.join("\n")).toContain("Biggest expenses");
    expect(top.lines.join("\n")).toContain("Food &amp; Drink: \u09F330.00");

    const list = await answerReportQuery(USER, query({ detail: "list", listLimit: 3 }), "2026-12-24", "saturday");
    expect(list).not.toHaveProperty("error");
    if ("error" in list) return;
    expect(list.lines.join("\n")).toContain("Transactions (3)");
  });

  it("caps range spans, escapes formatting, and splits long replies", async () => {
    const tooLarge = await answerReportQuery(USER, query({ range: { kind: "custom", from: "2020-01", to: "2026-12" } }), "2026-12-24", "saturday");
    expect(tooLarge).toHaveProperty("error");
    expect(MAX_QUERY_MONTHS).toBe(24);
    expect(escapeTelegramText("<b>A & B</b>")).toBe("&lt;b&gt;A &amp; B&lt;/b&gt;");
    expect(splitTelegramText("x".repeat(9000))).toHaveLength(3);
    expect(String(mongoose.Types.ObjectId.createFromHexString(USER))).toBe(USER);
  });

  it("matches category names first and reports closest on miss", () => {
    const categories = [
      { _id: FOOD, name: "Food & Drink", type: "expense" as const },
      { _id: SHOP, name: "Shopping", type: "expense" as const },
    ];
    expect(matchCategoryOrNote("food", categories, ["food at mamar dokan"])).toMatchObject({
      status: "category", matchedOn: "category", name: "Food & Drink",
    });
    expect(matchCategoryOrNote("mamar dokan", categories, ["food at mamar dokan"])).toMatchObject({
      status: "category", matchedOn: "note",
    });
    expect(matchCategoryOrNote("transport", categories, ["food at mamar dokan"]).status).toBe("not_found");
  });
});
