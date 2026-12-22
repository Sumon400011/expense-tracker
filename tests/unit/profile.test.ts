import { describe, expect, it } from "vitest";
import { parseOpeningBalanceInput } from "@/lib/money";
import { profileSchema } from "@/features/profile/schema";

describe("profile money and validation", () => {
  it("accepts zero and signed opening balances", () => {
    expect(parseOpeningBalanceInput("0")).toBe(0);
    expect(parseOpeningBalanceInput("-12.50")).toBe(-1250);
  });

  it("rejects opening balances with more than two decimals", () => {
    expect(() => parseOpeningBalanceInput("10.001")).toThrow();
  });

  it("validates profile fields", () => {
    expect(profileSchema.safeParse({ name: "Test User", openingBalance: "10.00" }).success).toBe(true);
  });
});
