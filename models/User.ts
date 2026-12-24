import mongoose, { InferSchemaType, Model } from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    currency: { type: String, enum: ["BDT"], default: "BDT", required: true },
    openingBalance: { type: Number, required: true, default: 0, min: 0 },
    tokenVersion: { type: Number, required: true, default: 0 },
    isAdmin: { type: Boolean, required: true, default: false },
    emailVerifiedAt: { type: Date, default: null },
    telegramDailyLimit: { type: Number, required: true, default: 100, min: 1 },
    telegramPerMinuteLimit: { type: Number, required: true, default: 10, min: 1 },
    telegramMaxItemsPerMessage: { type: Number, required: true, default: 20, min: 1 },
    telegramMaxMessageLength: { type: Number, required: true, default: 4000, min: 100 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type UserDocument = InferSchemaType<typeof userSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const User =
  (mongoose.models.User as Model<UserDocument>) ??
  mongoose.model<UserDocument>("User", userSchema);
