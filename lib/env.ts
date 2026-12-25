import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  APP_URL: z.string().trim().transform((value) => {
    if (!value) return undefined;
    return /^https?:\/\//i.test(value) ? value.replace(/\/+$/, "") : `https://${value.replace(/\/+$/, "")}`;
  }).pipe(z.string().url()).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_SECURE: z.enum(["true", "false"]).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().min(1).optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(16).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  REGISTRATION_MODE: z.enum(["open", "invite", "closed"]).default("open"),
  ADMIN_INVITE_SECRET: z.string().min(16).optional(),
  ADMIN_EMAIL: z.string().trim().email().optional(),
  TELEGRAM_DAILY_MESSAGE_LIMIT: z.coerce.number().int().min(1).default(100),
  TELEGRAM_PER_MINUTE_LIMIT: z.coerce.number().int().min(1).default(10),
  TELEGRAM_MAX_ITEMS_PER_MESSAGE: z.coerce.number().int().min(1).default(20),
  TELEGRAM_MAX_MESSAGE_LENGTH: z.coerce.number().int().min(100).default(4000),
  WEEK_START: z.enum(["saturday", "sunday", "monday"]).default("saturday"),
});

type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;
  cachedEnv = envSchema.parse({
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    APP_URL: process.env.APP_URL,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_FROM: process.env.SMTP_FROM,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    REGISTRATION_MODE: process.env.REGISTRATION_MODE,
    ADMIN_INVITE_SECRET: process.env.ADMIN_INVITE_SECRET,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    TELEGRAM_DAILY_MESSAGE_LIMIT: process.env.TELEGRAM_DAILY_MESSAGE_LIMIT,
    TELEGRAM_PER_MINUTE_LIMIT: process.env.TELEGRAM_PER_MINUTE_LIMIT,
    TELEGRAM_MAX_ITEMS_PER_MESSAGE: process.env.TELEGRAM_MAX_ITEMS_PER_MESSAGE,
    TELEGRAM_MAX_MESSAGE_LENGTH: process.env.TELEGRAM_MAX_MESSAGE_LENGTH,
    WEEK_START: process.env.WEEK_START,
  });
  return cachedEnv;
}

export const env = new Proxy({} as Env, {
  get(_target, property: keyof Env) {
    return getEnv()[property];
  },
});
