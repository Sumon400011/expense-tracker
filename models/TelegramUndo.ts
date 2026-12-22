import mongoose, { InferSchemaType, Model } from "mongoose";

const telegramUndoSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true, index: true },
    chatId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    transactionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Transaction", required: true }],
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true },
);

export type TelegramUndoDocument = InferSchemaType<typeof telegramUndoSchema>;

export const TelegramUndo =
  (mongoose.models.TelegramUndo as Model<TelegramUndoDocument>) ??
  mongoose.model<TelegramUndoDocument>("TelegramUndo", telegramUndoSchema);
