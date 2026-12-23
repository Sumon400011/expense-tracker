import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramUpdateSchema = new mongoose.Schema(
  {
    updateId: { type: Number, required: true, unique: true, index: true },
    processingAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type TelegramUpdateDocument = InferSchemaType<typeof telegramUpdateSchema>;

export const TelegramUpdate =
  (mongoose.models.TelegramUpdate as Model<TelegramUpdateDocument>) ??
  mongoose.model<TelegramUpdateDocument>("TelegramUpdate", telegramUpdateSchema);
