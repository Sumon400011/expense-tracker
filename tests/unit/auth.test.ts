import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/features/auth/schema";
import { getAppUrl } from "@/lib/app-url";

describe("auth schemas", () => {
  it("normalizes registration email", () => {
    const result = registerSchema.safeParse({
      name: "Test User",
      email: "  USER@Example.COM ",
      password: "long-password",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("user@example.com");
  });

  it("rejects weak passwords", () => {
    expect(registerSchema.safeParse({
      name: "Test",
      email: "test@example.com",
      password: "short",
    }).success).toBe(false);
  });

  it("accepts only valid reset token shape", () => {
    expect(resetPasswordSchema.safeParse({
      token: "a".repeat(64),
      password: "another-long-password",
    }).success).toBe(true);
  });

  it("validates login and forgot-password input", () => {
    expect(loginSchema.safeParse({ email: "test@example.com", password: "x" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("accepts an optional invite code in registration input", () => {
    expect(registerSchema.safeParse({
      name: "Invite User",
      email: "invite@example.com",
      password: "another-long-password",
      inviteCode: "single-use-code",
    }).success).toBe(true);
  });

  it("builds verification URLs without double slashes", () => {
    expect(getAppUrl("https://example.com/", "verify-email?token=abc")).toBe(
      "https://example.com/verify-email?token=abc",
    );
    expect(getAppUrl("example.com", "verify-email?token=abc")).toBe(
      "https://example.com/verify-email?token=abc",
    );
  });
});
