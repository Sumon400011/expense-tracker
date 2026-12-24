"use server";

import "server-only";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { clearSessionCookie, requireVerifiedSession } from "@/lib/session";
import { parseOpeningBalanceInput } from "@/lib/money";
import { User } from "@/models/User";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { PasswordReset } from "@/models/PasswordReset";
import { TelegramLink } from "@/models/TelegramLink";
import { TelegramLinkCode } from "@/models/TelegramLinkCode";
import { TelegramUndo } from "@/models/TelegramUndo";
import { EmailVerification } from "@/models/EmailVerification";
import { TelegramUsage } from "@/models/TelegramUsage";
import { TelegramRate } from "@/models/TelegramRate";
import { Invite } from "@/models/Invite";
import * as crypto from "node:crypto";
import { changePasswordSchema, profileSchema } from "@/features/profile/schema";
import { env } from "@/lib/env";
import { sendEmailVerification } from "@/lib/mail";
import { getAppUrl } from "@/lib/app-url";

export type ProfileActionState = { ok: boolean; message: string };

export type TelegramLinkActionState =
  | { ok: true; code: string; message: string }
  | { ok: false; code: null; message: string };

export async function resendEmailVerificationAction(
  _previous: ProfileActionState,
): Promise<ProfileActionState> {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  const user = await User.findById(userId).select("email emailVerifiedAt").lean();
  if (!user) return { ok: false, message: "Account not found." };
  if (user.emailVerifiedAt) {
    revalidatePath("/profile");
    return { ok: true, message: "Your email is already verified." };
  }

  await EmailVerification.updateMany(
    { userId, usedAt: null },
    { $set: { usedAt: new Date() } },
  );
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  await EmailVerification.create({
    userId,
    tokenHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const verificationUrl = getAppUrl(env.APP_URL, `verify-email?token=${encodeURIComponent(rawToken)}`);
  try {
    await sendEmailVerification(user.email, verificationUrl);
  } catch {
    return { ok: false, message: "Could not send a verification email. Please try again later." };
  }
  revalidatePath("/profile");
  return { ok: true, message: "Verification email sent. Check your inbox." };
}

export async function createTelegramLinkAction(
  _previous: TelegramLinkActionState,
): Promise<TelegramLinkActionState> {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  const user = await User.findById(userId).select("emailVerifiedAt").lean();
  if (!user?.emailVerifiedAt) {
    return { ok: false, code: null, message: "Verify your email before linking Telegram." };
  }
  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");
  await TelegramLinkCode.deleteMany({ userId });
  await TelegramLinkCode.create({
    codeHash,
    userId,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });
  return { ok: true, code, message: "Send this code to the Telegram bot." };
}

export async function disconnectTelegramAction(
  _previous: ProfileActionState,
): Promise<ProfileActionState> {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  await TelegramLink.deleteOne({ userId });
  await TelegramLinkCode.deleteMany({ userId });
  revalidatePath("/profile");
  return { ok: true, message: "Telegram disconnected." };
}

export async function updateProfileAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    openingBalance: formData.get("openingBalance"),
  });
  if (!parsed.success) return { ok: false, message: "Please check your profile details." };
  let openingBalance: number;
  try {
    const paisa = parseOpeningBalanceInput(parsed.data.openingBalance);
    openingBalance = paisa;
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Invalid opening balance." };
  }
  await connectDb();
  await User.updateOne(
    { _id: userId },
    { $set: { name: parsed.data.name, openingBalance } },
  );
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return { ok: true, message: "Profile updated." };
}

export async function changePasswordAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const { userId } = await requireVerifiedSession();
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) return { ok: false, message: "Please check both passwords." };
  await connectDb();
  const user = await User.findById(userId);
  if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return { ok: false, message: "The current password is incorrect." };
  }
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await User.updateOne(
    { _id: userId },
    { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
  );
  await PasswordReset.updateMany({ userId }, { $set: { usedAt: new Date() } });
  await clearSessionCookie();
  revalidatePath("/");
  redirect("/login");
}

export async function deleteAccountAction(): Promise<void> {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  await Promise.all([
    Transaction.deleteMany({ userId }),
    Budget.deleteMany({ userId }),
    Category.deleteMany({ userId }),
    PasswordReset.deleteMany({ userId }),
    TelegramLink.deleteMany({ userId }),
    TelegramLinkCode.deleteMany({ userId }),
    TelegramUndo.deleteMany({ userId }),
    EmailVerification.deleteMany({ userId }),
    TelegramUsage.deleteMany({ userId }),
    TelegramRate.deleteMany({ userId }),
    Invite.deleteMany({ usedBy: userId }),
  ]);
  await User.deleteOne({ _id: userId });
  await clearSessionCookie();
  revalidatePath("/");
  redirect("/register");
}
