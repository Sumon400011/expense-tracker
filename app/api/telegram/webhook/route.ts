import "server-only";

import crypto from "node:crypto";
import mongoose from "mongoose";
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
import { User } from "@/models/User";
import { formatSavedTransactions } from "@/lib/telegram-format";
import {
  GeminiTimeoutError,
  parseLocalReportIntent,
  parseWithGemini,
  type GeminiIntent,
  type ParsedTransaction,
} from "@/lib/telegram-gemini";
import {
  aggregateUserRange,
  buildScopedRangeMatch,
  buildTransactionCsv,
  escapeHtml,
  formatCategoryComparison,
  formatReport,
  formatPaisa,
  parseCompareRequest,
  parseReportRange,
  splitTelegramText,
} from "@/lib/telegram-report";
import { answerReportQuery } from "@/lib/telegram-query";
import { consumeTelegramAllowance, incrementTelegramUsage } from "@/lib/telegram-usage";

export const maxDuration = 30;

const HELP_PHRASES = [
  "Try one of these:",
  "spent 500 at mamar dokan",
  "how much did I spend at mamar dokan this month",
  "give me last month's report",
  "give me last 2 months report",
  "provide report from jan 2026 to july 2026",
  "food expenses last week",
  "total income in December",
  "biggest expenses this month",
  "last 10 transactions",
  "am I over budget?",
].join("\n");

function redactSecrets(value: string) {
  return value
    .replaceAll(env.TELEGRAM_BOT_TOKEN || "\0nevermatch\0", "[redacted]")
    .replaceAll(env.GEMINI_API_KEY || "\0nevermatch\0", "[redacted]")
    .replaceAll(env.TELEGRAM_WEBHOOK_SECRET || "\0nevermatch\0", "[redacted]")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[redacted]")
    .replace(/\b\d{6,10}:AA[0-9A-Za-z_-]{10,}\b/g, "[redacted]");
}

function fullError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redactSecrets(error.message),
      stack: error.stack ? redactSecrets(error.stack) : undefined,
    };
  }
  return { value: redactSecrets(String(error)) };
}

async function timed<T>(step: string, task: () => Promise<T>): Promise<T> {
  const started = performance.now();
  console.info("telegram_step_started", { step });
  try {
    const result = await task();
    console.info("telegram_step_completed", {
      step,
      durationMs: Math.round(performance.now() - started),
    });
    return result;
  } catch (error) {
    console.error("telegram_step_failed", {
      step,
      durationMs: Math.round(performance.now() - started),
      error: fullError(error),
    });
    throw error;
  }
}

function safeSecretMatch(received: string | null, expected: string | undefined) {
  if (!received || !expected) return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

async function sendTelegram(chatId: string, text: string, undoToken?: string) {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  for (const chunk of splitTelegramText(text)) {
    await timed("telegram_reply", async () => {
      const response = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: chunk,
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
    });
  }
}

async function sendTelegramDocument(chatId: string, filename: string, csv: string) {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const form = new FormData();
  form.set("chat_id", chatId);
  form.set("document", new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
  const response = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`,
    { method: "POST", body: form },
  );
  if (!response.ok) throw new Error(`Telegram sendDocument failed: ${response.status}`);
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

  if (!update.update_id) return NextResponse.json({ ok: true });

  let updateRecord: { _id: unknown; processedAt?: Date | null; processingAt?: Date | null } | null = null;
  try {
    await timed("db_connect", () => connectDb());
    try {
      updateRecord = await TelegramUpdate.create({ updateId: update.update_id, processingAt: new Date() });
    } catch (error) {
      if (!(error instanceof Error && "code" in error && (error as { code?: number }).code === 11000)) throw error;
      updateRecord = await TelegramUpdate.findOne({ updateId: update.update_id }).lean();
      if (updateRecord?.processedAt) return NextResponse.json({ ok: true });
      if (!updateRecord) throw new Error("Telegram update record disappeared");
      if (updateRecord.processingAt && updateRecord.processingAt.getTime() > Date.now() - 2 * 60 * 1000) {
        return NextResponse.json({ ok: true });
      }
      const leased = await TelegramUpdate.findOneAndUpdate(
        { _id: updateRecord._id, processedAt: null },
        { $set: { processingAt: new Date() } },
        { new: true },
      ).lean();
      if (!leased) return NextResponse.json({ ok: true });
    }
  } catch (error) {
    console.error("telegram_step_failed", { step: "deduplication", error: fullError(error) });
    return NextResponse.json({ ok: true });
  }

  const markProcessed = async () => {
    await TelegramUpdate.updateOne(
      { updateId: update.update_id },
      { $set: { processedAt: new Date(), processingAt: null } },
    );
  };
  const clearProcessing = async () => {
    await TelegramUpdate.updateOne(
      { updateId: update.update_id, processedAt: null },
      { $set: { processingAt: null } },
    );
  };
  const handleUnexpected = async (chatId: string, error: unknown) => {
    console.error("telegram_step_failed", { step: "unexpected", error: fullError(error) });
    try {
      await sendTelegram(chatId, "Something went wrong while processing. Please try again.");
      await markProcessed();
    } catch (replyError) {
      await clearProcessing();
      console.error("telegram_step_failed", { step: "fallback_reply", error: fullError(replyError) });
    }
  };

  try {
    if (update.callback_query) {
      const callbackChatId = update.callback_query.message?.chat?.id
        ? String(update.callback_query.message.chat.id)
        : "";
      const callbackId = update.callback_query.id || "";
      const data = update.callback_query.data || "";
      if (callbackChatId && data.startsWith("undo:")) {
        const token = data.slice("undo:".length);
        const undo = await timed("db_read", () => TelegramUndo.findOne({
          token,
          chatId: callbackChatId,
          expiresAt: { $gt: new Date() },
        }));
        if (!undo) {
          await answerTelegramCallback(callbackId, "This undo is no longer available.");
          await sendTelegram(callbackChatId, "This undo is no longer available.");
        } else {
          const result = await timed("db_write", () => Transaction.deleteMany({
            _id: { $in: undo.transactionIds },
            userId: undo.userId,
          }));
          await timed("db_write", () => TelegramUndo.deleteOne({ _id: undo._id }));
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
        }
      } else {
        await answerTelegramCallback(callbackId, "Unknown action.");
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (!update.message?.chat?.id) {
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    const chatId = String(update.message.chat.id);
    const text = (update.message.text || "").trim();

    if (!text) {
      await sendTelegram(chatId, "Please send a text expense message.");
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (text === "/start" || text.startsWith("/start ")) {
      await sendTelegram(chatId, "Welcome to Expense Tracker.\n\nLink this chat with: /link <code>\nThe code is available in your Expense Tracker profile.");
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (text.startsWith("/link")) {
      const code = text.replace(/^\/link\s*/i, "").trim();
      if (!/^\d{6}$/.test(code)) {
        await sendTelegram(chatId, "Send a valid six-digit code: /link 123456");
      } else {
        const codeHash = crypto.createHash("sha256").update(code).digest("hex");
        const linkCode = await timed("db_read", () => TelegramLinkCode.findOne({
          codeHash,
          expiresAt: { $gt: new Date() },
        }));
        if (!linkCode) {
          await sendTelegram(chatId, "This link code is invalid or expired.");
        } else {
          const targetUser = await timed("db_read", () => User.findById(linkCode.userId).select("emailVerifiedAt").lean());
          if (!targetUser?.emailVerifiedAt) {
            await sendTelegram(chatId, "Email verification is required before linking Telegram.");
          } else {
            const existingChat = await timed("db_read", () => TelegramLink.findOne({ chatId }));
            if (existingChat && String(existingChat.userId) !== String(linkCode.userId)) {
              await sendTelegram(chatId, "This Telegram chat is already linked to another account.");
            } else {
              const existingAccount = await timed("db_read", () => TelegramLink.findOne({ userId: linkCode.userId }));
              if (existingAccount && String(existingAccount.chatId) !== chatId) {
                await sendTelegram(chatId, "This account is already linked to another Telegram chat.");
              } else if (existingChat) {
                await sendTelegram(chatId, "This Telegram chat is already linked to your account.");
              } else {
                await timed("db_write", () => TelegramLink.findOneAndUpdate(
                  { userId: linkCode.userId },
                  {
                    $set: {
                      userId: linkCode.userId,
                      chatId,
                      username: update.message?.chat?.username || "",
                      linkedAt: new Date(),
                    },
                  },
                  { upsert: true, setDefaultsOnInsert: true },
                ));
                await timed("db_write", () => TelegramLinkCode.deleteMany({ userId: linkCode.userId }));
                await sendTelegram(chatId, "Telegram is now connected. Send a message such as: spent 850 on groceries.");
              }
            }
          }
        }
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    const telegramLink = await timed("db_read", () => TelegramLink.findOne({ chatId }));
    if (!telegramLink) {
      await sendTelegram(chatId, "Your Telegram chat is not linked. Open Profile and generate a link code.");
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    const today = dhakaCurrentDate();
    const userId = String(telegramLink.userId);
    const objectId = mongoose.Types.ObjectId.createFromHexString(userId);
    const telegramUser = await timed("db_read", () => User.findById(userId).lean());
    if (!telegramUser?.emailVerifiedAt) {
      await sendTelegram(chatId, "Email verification is required before using the Telegram bot.");
      await markProcessed();
      return NextResponse.json({ ok: true });
    }
    const weekStart = env.WEEK_START;
    const dailyLimit = telegramUser.telegramDailyLimit ?? env.TELEGRAM_DAILY_MESSAGE_LIMIT;
    const minuteLimit = telegramUser.telegramPerMinuteLimit ?? env.TELEGRAM_PER_MINUTE_LIMIT;
    const allowance = await timed("telegram_limit", () =>
      consumeTelegramAllowance(userId, today, dailyLimit, minuteLimit),
    );
    if (!allowance.allowed) {
      await sendTelegram(chatId, allowance.message);
      await markProcessed();
      return NextResponse.json({ ok: true });
    }
    const maxItems = telegramUser.telegramMaxItemsPerMessage ?? env.TELEGRAM_MAX_ITEMS_PER_MESSAGE;
    const maxMessageLength = telegramUser.telegramMaxMessageLength ?? env.TELEGRAM_MAX_MESSAGE_LENGTH;
    const boundedText = text.slice(0, maxMessageLength);
    if (text.length > maxMessageLength) {
      await sendTelegram(chatId, `Message length capped at ${maxMessageLength} characters. Remaining text was ignored.`);
    }

    if (/^\/unlink(?:\s+|$)/i.test(text)) {
      await timed("db_write", () => TelegramLink.deleteOne({ userId, chatId }));
      await timed("db_write", () => TelegramLinkCode.deleteMany({ userId }));
      await sendTelegram(chatId, "Telegram disconnected from this account.");
      await incrementTelegramUsage(userId, today, { dbCalls: 2 });
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (/^\/report(?:\s+|$)/i.test(text) || /^report(?:\s+(?:for\s+)?)?/i.test(text) && /\b(today|week|month|last month|last-month|january|february|march|april|may|june|july|august|september|october|november|december|\d{4}-\d{2})\b/i.test(text)) {
      const argument = text.replace(/^\/report\s*/i, "").replace(/^report\s*(?:for\s*)?/i, "").trim();
      const comparison = parseCompareRequest(text, today, weekStart);
      if (comparison) {
        const [current, previous] = comparison;
        const currentReport = await timed("report_aggregate", () => aggregateUserRange(userId, current));
        const previousReport = await timed("report_aggregate", () => aggregateUserRange(userId, previous));
        await incrementTelegramUsage(userId, today, { dbCalls: 2 });
        for (const chunk of formatCategoryComparison(current.label, previous.label, currentReport, previousReport)) {
          await sendTelegram(chatId, chunk);
        }
      } else {
        const range = parseReportRange(argument, today, { weekStart });
        if (!range) {
          await sendTelegram(chatId, "Use: /report today|week|month|last-month|YYYY-MM|YYYY-MM-DD..YYYY-MM-DD");
        } else {
          const report = await timed("report_aggregate", () => aggregateUserRange(userId, range));
          await incrementTelegramUsage(userId, today, { dbCalls: 1 });
          for (const chunk of formatReport(range.label, report)) {
            await sendTelegram(chatId, chunk);
          }
        }
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (/^compare\b/i.test(text)) {
      const comparison = parseCompareRequest(text, today, weekStart);
      if (comparison) {
        const [current, previous] = comparison;
        const [currentReport, previousReport] = await Promise.all([
          timed("report_aggregate", () => aggregateUserRange(userId, current)),
          timed("report_aggregate", () => aggregateUserRange(userId, previous)),
        ]);
        await incrementTelegramUsage(userId, today, { dbCalls: 2 });
        for (const chunk of formatCategoryComparison(current.label, previous.label, currentReport, previousReport)) {
          await sendTelegram(chatId, chunk);
        }
      } else {
        await sendTelegram(chatId, "Use: compare this month with last month");
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (/^\/export(?:\s+|$)/i.test(text)) {
      const argument = text.replace(/^\/export\s*/i, "").trim();
      const range = argument ? parseReportRange(argument, today, { weekStart }) : parseReportRange("month", today, { weekStart });
      if (!range) {
        await sendTelegram(chatId, "Use: /export today|week|month|last-month|YYYY-MM|YYYY-MM-DD..YYYY-MM-DD");
      } else {
        const query = buildScopedRangeMatch(userId, range.dateFrom, range.dateTo);
        const transactions = await timed("db_read", () => Transaction.find(query)
          .populate("categoryId", "name")
          .sort({ txnDate: -1, createdAt: -1 })
          .lean());
        await incrementTelegramUsage(userId, today, { dbCalls: 1 });
        const csv = buildTransactionCsv(transactions.map((transaction) => ({
          txnDate: transaction.txnDate,
          type: transaction.type,
          categoryId: transaction.categoryId,
          amount: transaction.amount,
          note: transaction.note,
        })));
        const filename = `transactions-${range.dateFrom}-${range.dateTo}.csv`;
        await timed("telegram_reply", () => sendTelegramDocument(chatId, filename, csv));
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    if (/^\/last(?:\s+|$)/i.test(text)) {
      const countArgument = text.replace(/^\/last\s*/i, "").trim();
      const parsedCount = countArgument ? Number(countArgument) : 10;
      const count = Number.isInteger(parsedCount) ? Math.min(20, Math.max(1, parsedCount)) : 10;
      const transactions = await timed("db_read", () => Transaction.find({ userId: objectId })
        .populate("categoryId", "name")
        .sort({ txnDate: -1, createdAt: -1 })
        .limit(count)
        .lean());
      await incrementTelegramUsage(userId, today, { dbCalls: 1 });
      if (!transactions.length) {
        await sendTelegram(chatId, "No transactions found.");
      } else {
        const lines = [`<b>Last ${transactions.length} transactions</b>`];
        for (const transaction of transactions) {
          const categoryName = (transaction.categoryId as unknown as { name?: string } | null)?.name ?? "Category";
          const note = transaction.note ? ` — ${escapeHtml(transaction.note)}` : "";
          const amount = formatPaisa(transaction.amount);
          lines.push(`${transaction.txnDate} • ${escapeHtml(categoryName)} • ${transaction.type === "income" ? "+" : "-"}${amount}${note}`);
        }
        for (const chunk of splitTelegramText(lines.join("\n"))) await sendTelegram(chatId, chunk);
      }
      await markProcessed();
      return NextResponse.json({ ok: true });
    }

    await sendTelegram(chatId, "Working on it...");

    try {
      await timed("parse", async () => {
          const categories = await timed("db_read", () => Category.find({ userId }).select("name type").lean());
          let intent: GeminiIntent | null = parseLocalReportIntent(boundedText);
          try {
              if (!intent) {
                intent = await timed("gemini_call", () => parseWithGemini(
                  boundedText,
                  today,
                  categories,
                  {
                    apiKey: env.GEMINI_API_KEY || "",
                    model: env.GEMINI_MODEL || "gemini-2.5-flash",
                    timeoutMs: 8000,
                  },
                ));
                await incrementTelegramUsage(userId, today, { geminiCalls: 1 });
              }
          } catch (error) {
            if (error instanceof GeminiTimeoutError) {
              await sendTelegram(chatId, "That took too long, please try again with a shorter message.");
              await markProcessed();
              return;
            }
            console.error("telegram_step_failed", { step: "gemini_intent", error: fullError(error) });
            await sendTelegram(chatId, `I could not understand that message.\n\n${HELP_PHRASES}`);
            await markProcessed();
            return;
          }

          if (!intent) {
            await sendTelegram(chatId, `I could not understand that message.\n\n${HELP_PHRASES}`);
            await markProcessed();
            return;
          }

          if (intent.intent === "clarify") {
            await sendTelegram(chatId, `${intent.question}\n\n${HELP_PHRASES}`);
            await markProcessed();
            return;
          }

          if (intent.intent === "report" || intent.intent === "query") {
            const reportIntent = intent;
            let result: Awaited<ReturnType<typeof answerReportQuery>>;
            try {
              result = await timed("report_query", () => answerReportQuery(userId, reportIntent, today, weekStart));
            } catch (error) {
              console.error("telegram_step_failed", { step: "report_query", error: fullError(error) });
              await sendTelegram(chatId, `Could not build that report. Please try again.\n\n${HELP_PHRASES}`);
              await markProcessed();
              return;
            }
            await incrementTelegramUsage(userId, today, { dbCalls: 1 });
            if ("error" in result) {
              await sendTelegram(chatId, `${result.error}\n\n${HELP_PHRASES}`);
            } else {
              for (const chunk of splitTelegramText(result.lines.join("\n"))) await sendTelegram(chatId, chunk);
            }
            await markProcessed();
            return;
          }

          if (intent.intent !== "add") {
            await sendTelegram(chatId, `I could not understand that message.\n\n${HELP_PHRASES}`);
            await markProcessed();
            return;
          }

          const transactions: ParsedTransaction[] = intent.transactions.slice(0, maxItems);
          if (transactions.length === 0) {
            await sendTelegram(chatId, `I could not find an amount or expense in that message.\n\n${HELP_PHRASES}`);
            await markProcessed();
            return;
          }

          const normalized: Array<{ amount: number; type: "income" | "expense"; categoryId: string; categoryName: string; txnDate: string; note: string }> = [];
          for (const transaction of transactions) {
            const amount = Math.round(Number(transaction.amount) * 100);
            const type = transaction.type === "income" ? "income" : "expense";
            if (!Number.isFinite(amount) || amount < 1) continue;
            const txnDate = transaction.txnDate && validDate(transaction.txnDate) ? transaction.txnDate : today;
            const hint = (transaction.categoryHint || "").trim().toLowerCase();
            const category = categories.find((item) => item.type === type && item.name.toLowerCase() === hint) ||
              categories.find((item) => item.type === type && item.name.toLowerCase().includes(hint)) ||
              categories.find((item) => item.type === type);
            if (!category) {
              await sendTelegram(chatId, "Create a category for this transaction type before adding it through Telegram.");
              await markProcessed();
              return;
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
            await markProcessed();
            return;
          }

          const saved = await timed("db_write", () => Transaction.insertMany(normalized.map((transaction) => ({
            amount: transaction.amount,
            type: transaction.type,
            categoryId: transaction.categoryId,
            txnDate: transaction.txnDate,
            note: transaction.note,
            userId,
          }))));
          const undoToken = crypto.randomBytes(12).toString("hex");
          await timed("db_write", () => TelegramUndo.create({
            token: undoToken,
            chatId,
            userId,
            transactionIds: saved.map((transaction) => transaction._id),
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          }));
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
          await markProcessed();
      });
    } catch (error) {
      await handleUnexpected(chatId, error);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const chatId = update.message?.chat?.id ? String(update.message.chat.id) : "";
    if (chatId) await handleUnexpected(chatId, error);
    else await clearProcessing();
    return NextResponse.json({ ok: true });
  }
}
