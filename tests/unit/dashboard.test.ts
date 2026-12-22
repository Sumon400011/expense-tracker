import { describe, expect, it } from "vitest";
import { dashboardSchema } from "@/features/dashboard/schema";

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
