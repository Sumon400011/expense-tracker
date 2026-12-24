import "server-only";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { User } from "@/models/User";
import { TelegramLink } from "@/models/TelegramLink";

export async function getProfile() {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  return User.findById(userId).select("name email emailVerifiedAt openingBalance currency").lean();
}

export async function getTelegramConnection() {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  return TelegramLink.findOne({ userId }).select("chatId username").lean();
}
