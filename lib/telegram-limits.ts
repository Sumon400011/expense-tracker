export type TelegramLimitResult =
  | { allowed: true }
  | { allowed: false; reason: "daily" | "minute" };

export function enforceTelegramLimits(
  dailyCount: number,
  dailyLimit: number,
  minuteCount: number,
  minuteLimit: number,
): TelegramLimitResult {
  if (dailyCount >= dailyLimit) return { allowed: false, reason: "daily" };
  if (minuteCount >= minuteLimit) return { allowed: false, reason: "minute" };
  return { allowed: true };
}

export function getTelegramMinuteKey(date = new Date()) {
  return date.toISOString().slice(0, 16);
}
