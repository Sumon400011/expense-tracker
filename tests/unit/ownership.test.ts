import { describe, expect, it } from "vitest";
import { assertUserOwner, objectIdSchema } from "@/lib/ownership";

describe("ownership guards", () => {
  it("accepts matching ObjectIds", () => {
    expect(objectIdSchema.safeParse("507f1f77bcf86cd799439011").success).toBe(true);
  });

  it("rejects non-ObjectId strings", () => {
    expect(objectIdSchema.safeParse("$ne").success).toBe(false);
  });

  it("rejects cross-user access", () => {
    expect(() => assertUserOwner("user-a", "user-b")).toThrow("FORBIDDEN");
  });

  it("allows an owned resource", () => {
    expect(() => assertUserOwner("user-a", "user-a")).not.toThrow();
  });
});
