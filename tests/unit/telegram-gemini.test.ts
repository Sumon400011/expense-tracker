import { describe, expect, it, vi } from "vitest";
import {
  GeminiTimeoutError,
  MalformedGeminiOutputError,
  parseSimpleTransactions,
  parseWithGemini,
} from "@/lib/telegram-gemini";

describe("Telegram Gemini parser", () => {
  it("falls back to deterministic parsing for multiple simple messages", () => {
    const transactions = parseSimpleTransactions(
      "spent 200 for food.\nspent 100 for lunch yesterday.",
      "2026-12-24",
    );

    expect(transactions).toHaveLength(2);
    expect(transactions[0]).toMatchObject({
      amount: 200,
      type: "expense",
      categoryHint: "food",
      txnDate: "2026-12-24",
    });
    expect(transactions[1]).toMatchObject({
      amount: 100,
      type: "expense",
      categoryHint: "lunch",
      txnDate: "2026-12-23",
    });
  });

  it("returns multiple parsed transactions", async () => {
    const fetchImpl = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              transactions: [
                { amount: 250, type: "expense", categoryHint: "Food", txnDate: "2026-12-23", note: "Lunch" },
                { amount: 60, type: "expense", categoryHint: "Transport", txnDate: "2026-12-23", note: "Rickshaw" },
                { amount: 300, type: "expense", categoryHint: "Health", txnDate: "2026-12-23", note: "Medicine" },
                { amount: 500, type: "expense", categoryHint: "Shopping", txnDate: "2026-12-23", note: "Mamar Dokan" },
                { amount: 5000, type: "income", categoryHint: "Freelance", txnDate: "2026-12-23", note: "Freelance project" },
              ],
            }),
          }],
        },
      }],
    }), { status: 200 }));

    const transactions = await parseWithGemini(
      "Today I had lunch for 250 taka, paid 60 for rickshaw, bought medicine for 300, and spent 500 at Mamar Dokan. Also received 5000 from a freelance project.",
      "2026-12-23",
      [{ name: "Food", type: "expense" }],
      { apiKey: "test-key", model: "gemini-3.5-flash", fetchImpl: fetchImpl as typeof fetch },
    );

    expect(transactions).toHaveLength(5);
    expect(transactions[4]).toMatchObject({ amount: 5000, type: "income" });
    const request = JSON.parse(fetchImpl.mock.calls[0][1]?.body as string);
    expect(request.generationConfig.responseMimeType).toBe("application/json");
    expect(request.generationConfig.responseSchema.type).toBe("object");
    expect(request.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it("returns a timeout error when Gemini exceeds the limit", async () => {
    const fetchImpl = vi.fn((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      }),
    );

    await expect(parseWithGemini(
      "lunch 250",
      "2026-12-23",
      [],
      { apiKey: "test-key", model: "gemini-2.5-flash", timeoutMs: 10, fetchImpl: fetchImpl as typeof fetch },
    )).rejects.toBeInstanceOf(GeminiTimeoutError);
  });

  it("rejects malformed model JSON", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "not json" }] } }],
    }), { status: 200 }));

    await expect(parseWithGemini(
      "lunch 250",
      "2026-12-23",
      [],
      { apiKey: "test-key", model: "gemini-2.5-flash", fetchImpl: fetchImpl as typeof fetch },
    )).rejects.toBeInstanceOf(MalformedGeminiOutputError);
  });
});
