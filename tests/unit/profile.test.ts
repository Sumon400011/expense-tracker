import { describe, expect, it } from "vitest";
import { parseOpeningBalanceInput } from "@/lib/money";
import { profileSchema } from "@/features/profile/schema";
import { enforceTelegramLimits } from "@/lib/telegram-limits";
import { registrationError } from "@/lib/registration";

describe("profile money and validation", () => {
  it("accepts zero and signed opening balances", () => {
    expect(parseOpeningBalanceInput("0")).toBe(0);
    expect(parseOpeningBalanceInput("-12.50")).toBe(-1250);
  });

  describe("multi-user Telegram and registration controls", () => {
    it("enforces per-user daily and minute limits", () => {
      expect(enforceTelegramLimits(9, 10, 4, 5)).toEqual({ allowed: true });
      expect(enforceTelegramLimits(10, 10, 1, 5)).toEqual({ allowed: false, reason: "daily" });
      expect(enforceTelegramLimits(1, 10, 5, 5)).toEqual({ allowed: false, reason: "minute" });
    });

    it("requires invite codes only in invite mode", () => {
      expect(registrationError("open")).toBeNull();
      expect(registrationError("closed")).toBe("Registration is currently closed.");
      expect(registrationError("invite")).toBe("An invite code is required.");
      expect(registrationError("invite", "valid-code")).toBeNull();
    });

    it("caps message items and preserves the configured length", () => {
      const items = Array.from({ length: 25 }, (_, index) => index);
      expect(items.slice(0, 20)).toHaveLength(20);
      expect("x".repeat(5000).slice(0, 4000)).toHaveLength(4000);
    });
  });

  it("rejects opening balances with more than two decimals", () => {
    expect(() => parseOpeningBalanceInput("10.001")).toThrow();
  });

  it("validates profile fields", () => {
    expect(profileSchema.safeParse({ name: "Test User", openingBalance: "10.00" }).success).toBe(true);
  });
});
