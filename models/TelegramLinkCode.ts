import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramLinkCodeSchema = new mongoose.Schema(
  {
    codeHash: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

export type TelegramLinkCodeDocument = InferSchemaType<typeof telegramLinkCodeSchema>;

export const TelegramLinkCode =
  (mongoose.models.TelegramLinkCode as Model<TelegramLinkCodeDocument>) ??
  mongoose.model<TelegramLinkCodeDocument>("TelegramLinkCode", telegramLinkCodeSchema);
