export type ParsedTransaction = {
  amount: number;
  type: "income" | "expense";
  categoryHint: string;
  txnDate?: string;
  note?: string;
};

export type GeminiIntent =
  | { intent: "add"; transactions: ParsedTransaction[] }
  | {
      intent: "report" | "query";
      range: {
        kind:
          | "today" | "yesterday" | "this_week" | "last_week" | "this_month" | "last_month"
          | "last_n_months" | "this_year" | "last_year" | "month" | "custom" | "all_time";
        n?: number;
        month?: string;
        from?: string;
        to?: string;
      };
      typeFilter?: "expense" | "income" | "both";
      category?: string;
      search?: string;
      groupBy?: "none" | "category" | "month" | "day";
      detail?: "summary" | "top_expenses" | "list";
      listLimit?: number;
    }
  | { intent: "clarify"; question: string };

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

    const isIncome = /\b(received|got|earned|income|salary|freelance|deposit)\b/i.test(segment);
    const hintMatch = segment.match(/\b(?:for|on|from|at)\s+(.+?)(?:\s+yesterday|\s+today)?$/i);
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

export function parseLocalReportIntent(text: string): GeminiIntent | null {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[’']/g, "");

  if (!/\b(today|todays)\b/.test(normalized)) return null;
  if (!/\b(expense|expenses|spending|spent|cost|costs)\b/.test(normalized)) return null;
  if (!/\b(report|how much|how many|show|give|total|what|todays|today)\b/.test(normalized)) return null;

  const hasAmount = /\b\d+(?:[,.]\d+)?\b/.test(normalized);
  if (hasAmount) return null;

  return {
    intent: "query",
    range: { kind: "today" },
    typeFilter: "expense",
    groupBy: "category",
    detail: "summary",
  };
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

const intentSchema = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["add", "report", "query", "clarify"] },
    transactions: { type: "array", items: transactionSchema },
    range: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: [
            "today", "yesterday", "this_week", "last_week", "this_month", "last_month",
            "last_n_months", "this_year", "last_year", "month", "custom", "all_time",
          ],
        },
        n: { type: "number" },
        month: { type: "string" },
        from: { type: "string" },
        to: { type: "string" },
      },
      required: ["kind"],
    },
    typeFilter: { type: "string", enum: ["expense", "income", "both"] },
    category: { type: "string" },
    search: { type: "string" },
    groupBy: { type: "string", enum: ["none", "category", "month", "day"] },
    detail: { type: "string", enum: ["summary", "top_expenses", "list"] },
    listLimit: { type: "number" },
    question: { type: "string" },
  },
  required: ["intent"],
};

function cleanTransaction(item: unknown): ParsedTransaction | null {
  if (!item || typeof item !== "object") return null;
  const t = item as Record<string, unknown>;
  if (typeof t.amount !== "number" || !Number.isFinite(t.amount) || t.amount <= 0) return null;
  if (t.type !== "income" && t.type !== "expense") return null;
  return {
    amount: t.amount,
    type: t.type,
    categoryHint: typeof t.categoryHint === "string" ? t.categoryHint : "Other",
    txnDate: typeof t.txnDate === "string" ? t.txnDate : undefined,
    note: typeof t.note === "string" ? t.note : undefined,
  };
}

export function normalizeGeminiIntent(raw: unknown): GeminiIntent | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.intent === "add") {
    const tx = Array.isArray(o.transactions) ? o.transactions.map(cleanTransaction).filter((x): x is ParsedTransaction => !!x) : [];
    return { intent: "add", transactions: tx };
  }
  if (o.intent === "clarify") {
    const question = typeof o.question === "string" && o.question.trim()
      ? o.question.trim().slice(0, 200)
      : "Do you want to add a transaction or see a report? Please reply with details.";
    return { intent: "clarify", question };
  }
  if (o.intent === "report" || o.intent === "query") {
    const rangeRaw = o.range && typeof o.range === "object" ? (o.range as Record<string, unknown>) : null;
    const kind = typeof rangeRaw?.kind === "string" ? rangeRaw.kind : "this_month";
    const allowed = new Set(["today","yesterday","this_week","last_week","this_month","last_month","last_n_months","this_year","last_year","month","custom","all_time"]);
    if (!allowed.has(kind)) return null;
    const n = typeof rangeRaw?.n === "number" && Number.isFinite(rangeRaw.n) ? Math.max(1, Math.min(24, Math.floor(rangeRaw.n))) : undefined;
    const month = typeof rangeRaw?.month === "string" ? rangeRaw.month : undefined;
    const from = typeof rangeRaw?.from === "string" ? rangeRaw.from : undefined;
    const to = typeof rangeRaw?.to === "string" ? rangeRaw.to : undefined;
    const typeFilter = o.typeFilter === "income" || o.typeFilter === "expense" || o.typeFilter === "both" ? o.typeFilter : "both";
    const groupBy = o.groupBy === "category" || o.groupBy === "month" || o.groupBy === "day" || o.groupBy === "none" ? o.groupBy : undefined;
    const detail = o.detail === "top_expenses" || o.detail === "list" || o.detail === "summary" ? o.detail : undefined;
    const listLimit = typeof o.listLimit === "number" && Number.isFinite(o.listLimit) ? Math.max(1, Math.min(20, Math.floor(o.listLimit))) : undefined;
    const category = typeof o.category === "string" && o.category.trim() ? o.category.trim().slice(0, 80) : undefined;
    const search = typeof o.search === "string" && o.search.trim() ? o.search.trim().slice(0, 80) : undefined;
    return {
      intent: o.intent,
      range: { kind: kind as GeminiIntent extends { range: infer R } ? R extends { kind: infer K } ? K : never : never, n, month, from, to },
      typeFilter,
      category,
      search,
      groupBy,
      detail,
      listLimit,
    } as GeminiIntent;
  }
  // Backward compat: old shape {transactions:[...]}
  if (Array.isArray(o.transactions)) {
    const tx = o.transactions.map(cleanTransaction).filter((x): x is ParsedTransaction => !!x);
    return { intent: "add", transactions: tx };
  }
  return null;
}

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
): Promise<GeminiIntent> {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs || 8000;
  const configuredModel = options.model || "gemini-2.5-flash";
  const model = configuredModel === "gemini-3.5-flash" ? "gemini-2.5-flash" : configuredModel;
  const categoryNames = categories.map((category) => `${category.name} (${category.type})`).join(", ");
  const prompt = [
    `You extract intent for a personal expense tracker bot.`,
    `Today (Asia/Dhaka): ${today}`,
    `Known categories: ${categoryNames || "none"}`,
    `User message: ${JSON.stringify(text)}`,
    `Decide intent:`,
    `- "add": user is logging/saving a transaction (amount + what it was for). Examples: "I spent 500 at mamar dokan", "spent 200 for food yesterday".`,
    `- "report" or "query": user is asking for totals/report/history/search/budget status. Examples: "how much did I spend at mamar dokan", "give me last months report", "last 10 transactions", "am I over budget?".`,
    `- Today's expense requests: "report today's expense", "today's expenses", "expense today", "how much did I spend today" must use intent="query", range.kind="today", typeFilter="expense", groupBy="category", detail="summary".`,
    `- "clarify": genuinely ambiguous; ask one short question and do not guess.`,
    `For add: return intent="add" and transactions[]. categoryHint should prefer a known category name when obvious; note should keep useful detail like shop name.`,
    `For report/query: return intent, range, typeFilter, category, search, groupBy, detail, listLimit.`,
    `Range.kind must be one of today,yesterday,this_week,last_week,this_month,last_month,last_n_months,this_year,last_year,month,custom,all_time.`,
    `For last N months use kind=last_n_months and n=N (N most recent complete calendar months).`,
    `For a named month use kind=month and month="YYYY-MM".`,
    `For custom ranges use kind=custom and from/to as YYYY-MM-DD or YYYY-MM.`,
    `Use search for merchant/shop/note text like "mamar dokan". Use category when a known category is meant.`,
    `Use detail=list and listLimit for "last 10 transactions". Use detail=top_expenses for "biggest expenses".`,
    `Use groupBy=month for multi-month reports, groupBy=category for category breakdowns, groupBy=day when useful.`,
    `Never compute numbers. Only extract parameters.`,
  ].join("\n");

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
            responseSchema: intentSchema,
            temperature: 0,
            ...(model.startsWith("gemini-3")
              ? { thinkingConfig: { thinkingLevel: "minimal" } }
              : { thinkingConfig: { thinkingBudget: 0 } }),
          },
        }),
      },
    );

    if (!response.ok) throw new Error(`Gemini request failed: ${response.status}`);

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
    const normalized = normalizeGeminiIntent(parsed);
    if (!normalized) throw new MalformedGeminiOutputError();
    return normalized;
  } catch (error) {
    if (controller.signal.aborted) throw new GeminiTimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
