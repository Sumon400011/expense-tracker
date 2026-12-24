import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramUsageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    messageCount: { type: Number, required: true, default: 0 },
    geminiCalls: { type: Number, required: true, default: 0 },
    dbCalls: { type: Number, required: true, default: 0 },
  },
  { timestamps: false },
);

telegramUsageSchema.index({ userId: 1, date: 1 }, { unique: true });

export type TelegramUsageDocument = InferSchemaType<typeof telegramUsageSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const TelegramUsage =
  (mongoose.models.TelegramUsage as Model<TelegramUsageDocument>) ??
  mongoose.model<TelegramUsageDocument>("TelegramUsage", telegramUsageSchema);
