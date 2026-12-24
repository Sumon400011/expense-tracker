"use server";

import "server-only";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connectDb } from "@/lib/db";
import { env } from "@/lib/env";
import { clearSessionCookie, createSessionToken, setSessionCookie } from "@/lib/session";
import { sendEmailVerification, sendPasswordResetEmail } from "@/lib/mail";
import { User } from "@/models/User";
import { Category } from "@/models/Category";
import { PasswordReset } from "@/models/PasswordReset";
import { Invite } from "@/models/Invite";
import { EmailVerification } from "@/models/EmailVerification";
import { registrationError } from "@/lib/registration";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/features/auth/schema";

export type AuthState = { ok: boolean; message: string };

const authAttempts = new Map<string, { count: number; resetAt: number }>();

function rateLimit(key: string, limit = 5, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

const defaultCategories = [
  { name: "Salary", type: "income" as const, color: "#198754" },
  { name: "Business", type: "income" as const, color: "#20c997" },
  { name: "Other Income", type: "income" as const, color: "#0dcaf0" },
  { name: "Food", type: "expense" as const, color: "#dc3545" },
  { name: "Transport", type: "expense" as const, color: "#fd7e14" },
  { name: "Housing", type: "expense" as const, color: "#6f42c1" },
  { name: "Utilities", type: "expense" as const, color: "#ffc107" },
  { name: "Health", type: "expense" as const, color: "#d63384" },
  { name: "Education", type: "expense" as const, color: "#0d6efd" },
  { name: "Other Expense", type: "expense" as const, color: "#6c757d" },
];

export async function registerAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    inviteCode: formData.get("inviteCode") || undefined,
  });
  if (!parsed.success) return { ok: false, message: "Please check the registration details." };
  const registrationMode = env.REGISTRATION_MODE;
  const modeError = registrationError(registrationMode, parsed.data.inviteCode);
  if (modeError) return { ok: false, message: modeError };
  if (!rateLimit(`register:${parsed.data.email}`)) {
    return { ok: false, message: "Too many attempts. Try again later." };
  }
  let existing;
  try {
    await connectDb();
    existing = await User.exists({ email: parsed.data.email });
  } catch (error) {
    console.error("Registration database/auth error", error);
    return { ok: false, message: "The service is temporarily unavailable. Please try again." };
  }
  if (existing) return { ok: false, message: "An account already exists with that email." };

  let inviteHash: string | null = null;
  if (registrationMode === "invite") {
    inviteHash = crypto.createHash("sha256").update(parsed.data.inviteCode || "").digest("hex");
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const mongo = (await import("mongoose")).default;
  const mongoSession = await mongo.startSession();
  let userId: string | null = null;
  let inviteId: unknown = null;
  try {
    await mongoSession.withTransaction(async () => {
      if (registrationMode === "invite") {
        const invite = await Invite.findOne(
          { codeHash: inviteHash, usedAt: null, usedBy: null },
        ).session(mongoSession);
        if (!invite) throw new Error("INVALID_INVITE");
        inviteId = invite._id;
      }
      const [user] = await User.create(
        [{
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          currency: "BDT",
          openingBalance: 0,
          tokenVersion: 0,
          emailVerifiedAt: null,
          telegramDailyLimit: env.TELEGRAM_DAILY_MESSAGE_LIMIT,
          telegramPerMinuteLimit: env.TELEGRAM_PER_MINUTE_LIMIT,
          telegramMaxItemsPerMessage: env.TELEGRAM_MAX_ITEMS_PER_MESSAGE,
          telegramMaxMessageLength: env.TELEGRAM_MAX_MESSAGE_LENGTH,
        }],
        { session: mongoSession },
      );
      userId = String(user._id);
      if (inviteId) {
        await Invite.updateOne(
          { _id: inviteId, usedAt: null, usedBy: null },
          { $set: { usedBy: user._id, usedAt: new Date() } },
          { session: mongoSession },
        );
      }
      await Category.insertMany(
        defaultCategories.map((category) => ({ ...category, userId: user._id })),
        { session: mongoSession, ordered: true },
      );
    });
  } catch (error) {
    await mongoSession.endSession();
    if (error instanceof Error && error.message === "INVALID_INVITE") {
      return { ok: false, message: "This invite code is invalid or has already been used." };
    }
    return {
      ok: false,
      message: "Could not create the account. MongoDB transactions require a replica set.",
    };
  }
  await mongoSession.endSession();
  if (!userId) return { ok: false, message: "Could not create the account." };
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(verificationToken).digest("hex");
  await EmailVerification.create({
    userId,
    tokenHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const verificationUrl = `${env.APP_URL ?? "http://localhost:3000"}/verify-email?token=${encodeURIComponent(verificationToken)}`;
  try {
    await sendEmailVerification(parsed.data.email, verificationUrl);
  } catch {
    // Account remains unverified; do not expose delivery failures as account success.
  }
  return { ok: true, message: "Account created. Check your email for a verification link." };
}

export async function loginAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, message: "Invalid email or password." };
  if (!rateLimit(`login:${parsed.data.email}`)) {
    return { ok: false, message: "Too many attempts. Try again later." };
  }
  let user;
  try {
    await connectDb();
    user = await User.findOne({ email: parsed.data.email });
  } catch (error) {
    console.error("Login database/auth error", error);
    return { ok: false, message: "The service is temporarily unavailable. Please try again." };
  }
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return { ok: false, message: "Invalid email or password." };
  }
  if (!user.emailVerifiedAt) {
    return { ok: false, message: "Verify your email before signing in." };
  }
  const token = await createSessionToken({
    sub: String(user._id),
    tokenVersion: user.tokenVersion,
  });
  await setSessionCookie(token);
  revalidatePath("/");
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  revalidatePath("/");
}

export async function forgotPasswordAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: true, message: "If that email exists, reset instructions have been sent." };
  }
  if (!rateLimit(`forgot:${parsed.data.email}`)) {
    return { ok: true, message: "If that email exists, reset instructions have been sent." };
  }
  await connectDb();
  const user = await User.findOne({ email: parsed.data.email }).select("_id email");
  if (user) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await PasswordReset.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      usedAt: null,
    });
    const resetUrl = `${env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${encodeURIComponent(rawToken)}`;
    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch {
      // Keep the public response indistinguishable even if mail delivery fails.
    }
  }
  return { ok: true, message: "If that email exists, reset instructions have been sent." };
}

export async function resetPasswordAction(
  _previous: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, message: "The reset link is invalid or expired." };
  await connectDb();
  const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const reset = await PasswordReset.findOneAndUpdate(
    {
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
  if (!reset) return { ok: false, message: "The reset link is invalid or expired." };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  await User.updateOne(
    { _id: reset.userId },
    { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
  );
  await clearSessionCookie();
  revalidatePath("/");
  return { ok: true, message: "Password reset. You can now sign in." };
}
