import "server-only";
import { TelegramUsage } from "@/models/TelegramUsage";
import { TelegramRate } from "@/models/TelegramRate";

export type TelegramUsageLimitResult =
  | { allowed: true }
  | { allowed: false; reason: "daily" | "minute"; message: string };

export async function consumeTelegramAllowance(
  userId: string,
  date: string,
  dailyLimit: number,
  perMinuteLimit: number,
): Promise<TelegramUsageLimitResult> {
  const minute = new Date().toISOString().slice(0, 16);
  const daily = await TelegramUsage.findOneAndUpdate(
    { userId, date },
    { $inc: { messageCount: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (daily.messageCount > dailyLimit) {
    await TelegramUsage.updateOne({ userId, date }, { $inc: { messageCount: -1 } });
    return {
      allowed: false,
      reason: "daily",
      message: `Daily Telegram message limit reached (${dailyLimit}). Please try again tomorrow.`,
    };
  }
  const minuteRecord = await TelegramRate.findOneAndUpdate(
    { userId, minute },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 2 * 60 * 1000) } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  if (minuteRecord.count > perMinuteLimit) {
    await TelegramUsage.updateOne({ userId, date }, { $inc: { messageCount: -1 } });
    await TelegramRate.updateOne({ userId, minute }, { $inc: { count: -1 } });
    return {
      allowed: false,
      reason: "minute",
      message: `Telegram rate limit reached (${perMinuteLimit} messages per minute). Please wait and try again.`,
    };
  }
  return { allowed: true };
}

export async function incrementTelegramUsage(
  userId: string,
  date: string,
  fields: { geminiCalls?: number; dbCalls?: number },
) {
  await TelegramUsage.updateOne(
    { userId, date },
    { $inc: fields },
    { upsert: true },
  );
}
