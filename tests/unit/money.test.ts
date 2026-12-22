import { describe, expect, it } from "vitest";
import { formatPaisa, parseMoneyInput } from "@/lib/money";

describe("parseMoneyInput", () => {
  it("converts decimal BDT to integer paisa", () => {
    expect(parseMoneyInput("12.34")).toBe(1234);
  });

  it("rejects zero and negative amounts", () => {
    expect(() => parseMoneyInput("0")).toThrow();
    expect(() => parseMoneyInput("-1")).toThrow();
  });

  it("rejects more than two decimal places", () => {
    expect(() => parseMoneyInput("1.001")).toThrow();
  });

  it("formats paisa as BDT", () => {
    expect(formatPaisa(1234)).toBe("৳12.34");
  });
});
