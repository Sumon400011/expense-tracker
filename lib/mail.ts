import "server-only";
import nodemailer from "nodemailer";
import { env } from "@/lib/env";

export async function sendPasswordResetEmail(email: string, resetUrl: string) {
  if (!env.SMTP_HOST || !env.SMTP_PORT) return;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === "true",
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
      : undefined,
  });
  await transport.sendMail({
    from: env.SMTP_FROM ?? "Expense Tracker <no-reply@example.com>",
    to: email,
    subject: "Reset your Expense Tracker password",
    text: `Reset your password: ${resetUrl}\nThis link expires soon.`,
  });
}

export async function sendEmailVerification(email: string, verificationUrl: string) {
  if (!env.SMTP_HOST || !env.SMTP_PORT) return;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === "true",
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
      : undefined,
  });
  await transport.sendMail({
    from: env.SMTP_FROM ?? "Expense Tracker <no-reply@example.com>",
    to: email,
    subject: "Verify your Expense Tracker email",
    text: `Verify your email: ${verificationUrl}\nThis link expires in 24 hours.`,
  });
}
