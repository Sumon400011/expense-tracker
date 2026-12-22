import { describe, expect, it } from "vitest";
import { escapeCsvFormula } from "@/lib/csv";

describe("CSV formula escaping", () => {
  it("prefixes formula-like values", () => {
    expect(escapeCsvFormula("=SUM(A1:A2)")).toBe("\"'=SUM(A1:A2)\"");
  });

  it("escapes embedded quotes", () => {
    expect(escapeCsvFormula('A "quoted" value')).toBe('"A ""quoted"" value"');
  });
});
