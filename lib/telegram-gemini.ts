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
