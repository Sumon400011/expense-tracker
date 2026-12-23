export type ParsedTransaction = {
  amount: number;
  type: "income" | "expense";
  categoryHint: string;
  txnDate?: string;
  note?: string;
};

export class GeminiTimeoutError extends Error {
  constructor() {
    super("Gemini request timed out");
    this.name = "GeminiTimeoutError";
  }
}

export class MalformedGeminiOutputError extends Error {
  constructor() {
    super("Gemini returned malformed output");
    this.name = "MalformedGeminiOutputError";
  }
}

export function parseSimpleTransactions(text: string, today: string): ParsedTransaction[] {
  const yesterday = new Date(`${today}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayDate = yesterday.toISOString().slice(0, 10);

  const segments = text
    .split(/(?:\n+|[.!]+|\s+\band\s+)/i)
    .map((segment) => segment.trim())
    .filter(Boolean);

  return segments.flatMap((segment): ParsedTransaction[] => {
    const amountMatch = segment.match(/\b(?:tk|taka|bdt)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i)
      || segment.match(/([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:tk|taka|bdt)\b/i);
    if (!amountMatch) return [];

    const amount = Number(amountMatch[1].replaceAll(",", ""));
    if (!Number.isFinite(amount) || amount <= 0) return [];

    const isIncome = /\b(received|got|earned|income|salary|freelance)\b/i.test(segment);
    const hintMatch = segment.match(/\b(?:for|on|from)\s+(.+?)(?:\s+yesterday|\s+today)?$/i);
    const categoryHint = hintMatch?.[1]?.trim().replace(/\b(yesterday|today)\b/i, "").trim() || "Other";
    const txnDate = /\byesterday\b/i.test(segment) ? yesterdayDate : today;

    return [{
      amount,
      type: isIncome ? "income" : "expense",
      categoryHint,
      txnDate,
      note: segment.slice(0, 500),
    }];
  });
}

const transactionSchema = {
  type: "object",
  properties: {
    amount: { type: "number" },
    type: { type: "string", enum: ["income", "expense"] },
    categoryHint: { type: "string" },
    txnDate: { type: "string" },
    note: { type: "string" },
  },
  required: ["amount", "type", "categoryHint", "txnDate", "note"],
};

export async function parseWithGemini(
  text: string,
  today: string,
  categories: Array<{ name: string; type: "income" | "expense" }>,
  options: {
    apiKey: string;
    model: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  },
) {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs || 8000;
  const configuredModel = options.model || "gemini-2.5-flash";
  const model = configuredModel === "gemini-3.5-flash" ? "gemini-2.5-flash" : configuredModel;
  const categoryNames = categories
    .map((category) => `${category.name} (${category.type})`)
    .join(", ");
  const prompt = `Parse transactions. Today=${today}. Categories=${categoryNames || "Other"}.\nMessage=${JSON.stringify(text)}\nReturn all transactions, or {"transactions":[]}.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": options.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "object",
              properties: {
                transactions: {
                  type: "array",
                  items: transactionSchema,
                },
              },
              required: ["transactions"],
            },
            temperature: 0,
            ...(model.startsWith("gemini-3")
              ? { thinkingConfig: { thinkingLevel: "minimal" } }
              : { thinkingConfig: { thinkingBudget: 0 } }),
          },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Gemini request failed: ${response.status}`);
    }

    const data = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      throw new MalformedGeminiOutputError();
    }

    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("transactions" in parsed) ||
      !Array.isArray((parsed as { transactions?: unknown }).transactions)
    ) {
      throw new MalformedGeminiOutputError();
    }

    return (parsed as { transactions: unknown[] }).transactions.filter((item): item is ParsedTransaction =>
      !!item &&
      typeof item === "object" &&
      typeof (item as ParsedTransaction).amount === "number" &&
      ((item as ParsedTransaction).type === "income" || (item as ParsedTransaction).type === "expense") &&
      typeof (item as ParsedTransaction).categoryHint === "string",
    );
  } catch (error) {
    if (controller.signal.aborted) throw new GeminiTimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
