import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramRateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    minute: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true, expires: 120 },
  },
);

telegramRateSchema.index({ userId: 1, minute: 1 }, { unique: true });

export type TelegramRateDocument = InferSchemaType<typeof telegramRateSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const TelegramRate =
  (mongoose.models.TelegramRate as Model<TelegramRateDocument>) ??
  mongoose.model<TelegramRateDocument>("TelegramRate", telegramRateSchema);
