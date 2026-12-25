import { describe, expect, it, vi } from "vitest";
import {
  GeminiTimeoutError,
  MalformedGeminiOutputError,
  normalizeGeminiIntent,
  parseLocalReportIntent,
  parseSimpleTransactions,
  parseWithGemini,
  type GeminiIntent,
} from "@/lib/telegram-gemini";

function mockModel(reply: unknown) {
  return vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
  }), { status: 200 }));
}

async function parseMessage(text: string, reply: unknown, categories: Array<{ name: string; type: "income" | "expense" }> = []) {
  const fetchImpl = mockModel(reply);
  const intent = await parseWithGemini(text, "2026-12-24", categories, {
    apiKey: "test-key",
    model: "gemini-2.5-flash",
    fetchImpl: fetchImpl as typeof fetch,
  });
  const request = JSON.parse(fetchImpl.mock.calls[0][1]?.body as string);
  return { intent, request };
}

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

  it("extracts add transactions with the extended intent schema", async () => {
    const { intent, request } = await parseMessage(
      "Today I had lunch for 250 taka, paid 60 for rickshaw, and received 5000 from freelance.",
      {
        intent: "add",
        transactions: [
          { amount: 250, type: "expense", categoryHint: "Food", txnDate: "2026-12-24", note: "Lunch" },
          { amount: 60, type: "expense", categoryHint: "Transport", txnDate: "2026-12-24", note: "Rickshaw" },
          { amount: 5000, type: "income", categoryHint: "Freelance", txnDate: "2026-12-24", note: "Freelance project" },
        ],
      },
      [{ name: "Food", type: "expense" }],
    );

    expect(intent.intent).toBe("add");
    if (intent.intent !== "add") return;
    expect(intent.transactions).toHaveLength(3);
    expect(intent.transactions[2]).toMatchObject({ amount: 5000, type: "income" });
    expect(request.generationConfig.responseMimeType).toBe("application/json");
    expect(request.generationConfig.responseSchema.properties.intent.enum).toEqual(["add", "report", "query", "clarify"]);
    expect(request.generationConfig.responseSchema.properties.range.properties.kind.enum).toContain("last_n_months");
    expect(request.generationConfig.responseSchema.properties.groupBy.enum).toEqual(["none", "category", "month", "day"]);
    expect(request.generationConfig.responseSchema.properties.detail.enum).toEqual(["summary", "top_expenses", "list"]);
    expect(request.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(request.contents[0].parts[0].text).toContain("Today (Asia/Dhaka): 2026-12-24");
    expect(request.contents[0].parts[0].text).toContain("Food (expense)");
  });

  it("maps each example phrasing to the right intent parameters", async () => {
    const cases: Array<{ text: string; expected: GeminiIntent }> = [
      {
        text: "give me the last months report",
        expected: { intent: "report", range: { kind: "last_month" }, typeFilter: "both", groupBy: "category", detail: "summary" },
      },
      {
        text: "give me last 2 months report",
        expected: { intent: "report", range: { kind: "last_n_months", n: 2 }, typeFilter: "both", groupBy: "month", detail: "summary" },
      },
      {
        text: "provide report from jan 2026 to july 2026",
        expected: { intent: "report", range: { kind: "custom", from: "2026-01", to: "2026-07" }, typeFilter: "both", groupBy: "month", detail: "summary" },
      },
      {
        text: "how much I spent on mamar dokan this month",
        expected: { intent: "query", range: { kind: "this_month" }, typeFilter: "expense", search: "mamar dokan", groupBy: "category", detail: "summary" },
      },
      {
        text: "food expenses last week",
        expected: { intent: "query", range: { kind: "last_week" }, typeFilter: "expense", category: "food" },
      },
      {
        text: "total income in December",
        expected: { intent: "query", range: { kind: "month", month: "2026-12" }, typeFilter: "income" },
      },
      {
        text: "biggest expenses this month",
        expected: { intent: "query", range: { kind: "this_month" }, typeFilter: "expense", detail: "top_expenses" },
      },
      {
        text: "last 10 transactions",
        expected: { intent: "query", range: { kind: "all_time" }, typeFilter: "both", detail: "list", listLimit: 10 },
      },
      {
        text: "am I over budget?",
        expected: { intent: "query", range: { kind: "this_month" }, typeFilter: "expense" },
      },
    ];

    for (const item of cases) {
      const { intent } = await parseMessage(item.text, item.expected);
      expect(intent).toEqual(item.expected);
    }
  });

  it("tells add apart from query and asks for clarification when unsure", async () => {
    const add = await parseMessage("I spent 500 at mamar dokan", {
      intent: "add",
      transactions: [{ amount: 500, type: "expense", categoryHint: "Other", txnDate: "2026-12-24", note: "mamar dokan" }],
    });
    expect(add.intent.intent).toBe("add");

    const query = await parseMessage("how much did I spend at mamar dokan", {
      intent: "query",
      range: { kind: "this_month" },
      typeFilter: "expense",
      search: "mamar dokan",
    });
    expect(query.intent.intent).toBe("query");
    if (query.intent.intent === "query") expect(query.intent.search).toBe("mamar dokan");

    const clarify = await parseMessage("mamar dokan", {
      intent: "clarify",
      question: "Did you want to log a purchase at mamar dokan or see how much you spent there?",
    });
    expect(clarify.intent).toEqual({
      intent: "clarify",
      question: "Did you want to log a purchase at mamar dokan or see how much you spent there?",
    });
  });

  it("recognizes today's expense requests locally", () => {
    expect(parseLocalReportIntent("report todays expense")).toEqual({
      intent: "query",
      range: { kind: "today" },
      typeFilter: "expense",
      groupBy: "category",
      detail: "summary",
    });
    expect(parseLocalReportIntent("today's expenses")).not.toBeNull();
    expect(parseLocalReportIntent("I spent 500 today")).toBeNull();
  });

  it("accepts Bangla and mixed Bangla-English phrasing", async () => {
    const bangla = await parseMessage("এই মাসে খাবারে কত টাকা খরচ হয়েছে?", {
      intent: "query",
      range: { kind: "this_month" },
      typeFilter: "expense",
      category: "Food",
    });
    expect(bangla.intent).toMatchObject({ intent: "query", range: { kind: "this_month" }, typeFilter: "expense", category: "Food" });

    const mixed = await parseMessage("গত মাসের report দাও", {
      intent: "report",
      range: { kind: "last_month" },
      groupBy: "category",
    });
    expect(mixed.intent).toMatchObject({ intent: "report", range: { kind: "last_month" }, groupBy: "category" });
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
    const fetchImpl = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "not json" }] } }],
    }), { status: 200 }));

    await expect(parseWithGemini(
      "lunch 250",
      "2026-12-23",
      [],
      { apiKey: "test-key", model: "gemini-2.5-flash", fetchImpl: fetchImpl as typeof fetch },
    )).rejects.toBeInstanceOf(MalformedGeminiOutputError);
  });

  it("rejects invalid intent payloads and accepts legacy add shape", () => {
    expect(normalizeGeminiIntent({ intent: "report", range: { kind: "bogus" } })).toBeNull();
    expect(normalizeGeminiIntent({ transactions: [{ amount: 100, type: "expense", categoryHint: "Food" }] }))
      .toEqual({ intent: "add", transactions: [{ amount: 100, type: "expense", categoryHint: "Food" }] });
  });
});
