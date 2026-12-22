import "server-only";

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { env } from "@/lib/env";
import { dhakaCurrentDate } from "@/lib/dates";
import { Category } from "@/models/Category";
import { TelegramLink } from "@/models/TelegramLink";
import { TelegramLinkCode } from "@/models/TelegramLinkCode";
import { TelegramUpdate } from "@/models/TelegramUpdate";
import { Transaction } from "@/models/Transaction";
import { TelegramUndo } from "@/models/TelegramUndo";
import { formatSavedTransactions } from "@/lib/telegram-format";


type ParsedTransaction = {
  amount: number;
  type: "income" | "expense";
  categoryHint: string;
  txnDate?: string;
  note?: string;
};

function safeSecretMatch(received: string | null, expected: string | undefined) {
  if (!received || !expected) return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

async function sendTelegram(chatId: string, text: string, undoToken?: string) {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const response = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...(undoToken
          ? {
              reply_markup: {
                inline_keyboard: [[
                  { text: "↶ Undo", callback_data: `undo:${undoToken}` },
                ]],
              },
            }
          : {}),
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Telegram sendMessage failed: ${response.status}`);
  }
}

async function answerTelegramCallback(callbackId: string, text: string) {
  if (!env.TELEGRAM_BOT_TOKEN) return;
  await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/answerCallbackQuery`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackId,
        text,
        show_alert: false,
      }),
    },
  );
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function parseWithGemini(text: string, today: string, categories: Array<{ name: string; type: "income" | "expense" }>) {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = `Parse this expense or income message into valid JSON only.
Today is ${today}.
Available categories:
${categories.map((category) => `- ${category.name} (${category.type})`).join("\n")}

Return:
{"transactions":[{"amount":number,"type":"income|expense","categoryHint":"exact category name or closest category","txnDate":"YYYY-MM-DD","note":"short note"}]}

Rules:
- Amount must be a positive number in BDT.
- Use income only for money received.
- Prefer an exact available category when possible.
- If no category is appropriate, use "Other".
- If no amount or no clear transaction is present, return {"transactions":[]}.
- Message: ${JSON.stringify(text)}
`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0,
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
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned) as { transactions?: ParsedTransaction[] };
  return Array.isArray(parsed.transactions) ? parsed.transactions : [];
}

export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-telegram-bot-api-secret-token");
  if (!safeSecretMatch(secret, env.TELEGRAM_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const update = await request.json() as {
    update_id?: number;
    callback_query?: {
      id?: string;
      data?: string;
      message?: { chat?: { id?: number } };
    };
    message?: {
      chat?: { id?: number; username?: string };
      text?: string;
    };
  };

  if (!update.update_id) {
    return NextResponse.json({ ok: true });
  }

  await connectDb();
  try {
    await TelegramUpdate.create({ updateId: update.update_id });
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as { code?: number }).code === 11000) {
      return NextResponse.json({ ok: true });
    }
    throw error;
  }

  if (update.callback_query) {
    const callbackChatId = update.callback_query.message?.chat?.id
      ? String(update.callback_query.message.chat.id)
      : "";
    const callbackId = update.callback_query.id || "";
    const data = update.callback_query.data || "";
    if (callbackChatId && data.startsWith("undo:")) {
      const token = data.slice("undo:".length);
      const undo = await TelegramUndo.findOne({
        token,
        chatId: callbackChatId,
        expiresAt: { $gt: new Date() },
      });
      if (!undo) {
        await answerTelegramCallback(callbackId, "This undo is no longer available.");
        await sendTelegram(callbackChatId, "This undo is no longer available.");
        return NextResponse.json({ ok: true });
      }
      const result = await Transaction.deleteMany({
        _id: { $in: undo.transactionIds },
        userId: undo.userId,
      });
      await TelegramUndo.deleteOne({ _id: undo._id });
      await answerTelegramCallback(
        callbackId,
        result.deletedCount > 0 ? "Saved transactions undone." : "Transactions were already removed.",
      );
      await sendTelegram(
        callbackChatId,
        result.deletedCount > 0
          ? `↶ Undone ${result.deletedCount} transaction${result.deletedCount === 1 ? "" : "s"}.`
          : "Transactions were already removed.",
      );
      return NextResponse.json({ ok: true });
    }
    await answerTelegramCallback(callbackId, "Unknown action.");
    return NextResponse.json({ ok: true });
  }

  if (!update.message?.chat?.id) {
    return NextResponse.json({ ok: true });
  }

  const chatId = String(update.message.chat.id);
  const text = (update.message.text || "").trim();

  if (!text) {
    await sendTelegram(chatId, "Please send a text expense message.");
    return NextResponse.json({ ok: true });
  }

  if (text === "/start" || text.startsWith("/start ")) {
    await sendTelegram(
      chatId,
      "Welcome to Expense Tracker.\n\nLink this chat with: /link <code>\nThe code is available in your Expense Tracker profile.",
    );
    return NextResponse.json({ ok: true });
  }

  if (text.startsWith("/link")) {
    const code = text.replace(/^\/link\s*/i, "").trim();
    if (!/^\d{6}$/.test(code)) {
      await sendTelegram(chatId, "Send a valid six-digit code: /link 123456");
      return NextResponse.json({ ok: true });
    }

    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const linkCode = await TelegramLinkCode.findOne({
      codeHash,
      expiresAt: { $gt: new Date() },
    });

    if (!linkCode) {
      await sendTelegram(chatId, "This link code is invalid or expired.");
      return NextResponse.json({ ok: true });
    }

    const existing = await TelegramLink.findOne({ chatId });
    if (existing && String(existing.userId) !== String(linkCode.userId)) {
      await sendTelegram(chatId, "This Telegram chat is already linked to another account.");
      return NextResponse.json({ ok: true });
    }

    await TelegramLink.findOneAndUpdate(
      { userId: linkCode.userId },
      {
        $set: {
          userId: linkCode.userId,
          chatId,
          username: update.message.chat?.username || "",
          linkedAt: new Date(),
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
    await TelegramLinkCode.deleteMany({ userId: linkCode.userId });
    await sendTelegram(chatId, "Telegram is now connected. Send a message such as: spent 850 on groceries.");
    return NextResponse.json({ ok: true });
  }

  const telegramLink = await TelegramLink.findOne({ chatId });
  if (!telegramLink) {
    await sendTelegram(chatId, "Your Telegram chat is not linked. Open Profile and generate a link code.");
    return NextResponse.json({ ok: true });
  }

  const userId = String(telegramLink.userId);
  const categories = await Category.find({ userId }).select("name type").lean();
  let transactions: ParsedTransaction[];
  try {
    transactions = await parseWithGemini(text, dhakaCurrentDate(), categories);
  } catch (error) {
    await sendTelegram(chatId, "I could not process that message. Please try again.");
    return NextResponse.json({ ok: true });
  }

  if (transactions.length === 0) {
    await sendTelegram(chatId, "I could not find an amount or expense in that message.");
    return NextResponse.json({ ok: true });
  }

  const normalized: Array<{ amount: number; type: "income" | "expense"; categoryId: string; categoryName: string; txnDate: string; note: string }> = [];
  for (const transaction of transactions) {
    const amount = Math.round(Number(transaction.amount) * 100);
    const type = transaction.type === "income" ? "income" : "expense";
    if (!Number.isFinite(amount) || amount < 1) continue;
    const txnDate = transaction.txnDate && validDate(transaction.txnDate) ? transaction.txnDate : dhakaCurrentDate();
    const hint = (transaction.categoryHint || "").trim().toLowerCase();
    const category = categories.find((item) => item.type === type && item.name.toLowerCase() === hint) ||
      categories.find((item) => item.type === type && item.name.toLowerCase().includes(hint)) ||
      categories.find((item) => item.type === type);
    if (!category) {
      await sendTelegram(chatId, "Create a category for this transaction type before adding it through Telegram.");
      return NextResponse.json({ ok: true });
    }
    normalized.push({
      amount,
      type,
      categoryId: String(category._id),
      categoryName: category.name,
      txnDate,
      note: (transaction.note || text).trim().slice(0, 500),
    });
  }

  if (normalized.length === 0) {
    await sendTelegram(chatId, "Please include a valid positive amount.");
    return NextResponse.json({ ok: true });
  }

  const saved = await Transaction.insertMany(normalized.map(({ categoryName, ...transaction }) => ({
    ...transaction,
    userId,
  })));
  const undoToken = crypto.randomBytes(12).toString("hex");
  await TelegramUndo.create({
    token: undoToken,
    chatId,
    userId,
    transactionIds: saved.map((transaction) => transaction._id),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const today = dhakaCurrentDate();
  const confirmation = formatSavedTransactions(
    normalized.map((transaction) => ({
      amount: transaction.amount,
      type: transaction.type,
      categoryName: transaction.categoryName,
      txnDate: transaction.txnDate,
      note: transaction.note,
    })),
    today,
  );
  await sendTelegram(chatId, confirmation, undoToken);
  return NextResponse.json({ ok: true });
}
