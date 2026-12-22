import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramLinkSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    chatId: { type: String, required: true, unique: true, index: true },
    username: { type: String, default: "" },
    linkedAt: { type: Date, required: true, default: Date.now },
  },
);

export type TelegramLinkDocument = InferSchemaType<typeof telegramLinkSchema>;

export const TelegramLink =
  (mongoose.models.TelegramLink as Model<TelegramLinkDocument>) ??
  mongoose.model<TelegramLinkDocument>("TelegramLink", telegramLinkSchema);
