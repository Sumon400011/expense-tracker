import { describe, expect, it } from "vitest";
import { dashboardSchema } from "@/features/dashboard/schema";
import { calculateRunningBalance } from "@/lib/money";

describe("dashboard filters", () => {
  it("accepts a valid month and range", () => {
    expect(dashboardSchema.safeParse({
      month: "2026-12",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31",
    }).success).toBe(true);
  });

  it("rejects a reversed range", () => {
    expect(dashboardSchema.safeParse({
      month: "2026-12",
      dateFrom: "2026-12-31",
      dateTo: "2026-12-01",
    }).success).toBe(false);
  });
});

describe("dashboard running balance", () => {
  it("adds income and subtracts expenses from the opening balance", () => {
    expect(calculateRunningBalance(10000, 50000, 12500)).toBe(47500);
  });

  it("supports a negative opening balance", () => {
    expect(calculateRunningBalance(-5000, 2000, 10000)).toBe(-13000);
  });
});
