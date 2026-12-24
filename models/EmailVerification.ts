import mongoose, { InferSchemaType, Model } from "mongoose";

const emailVerificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export type EmailVerificationDocument = InferSchemaType<typeof emailVerificationSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const EmailVerification =
  (mongoose.models.EmailVerification as Model<EmailVerificationDocument>) ??
  mongoose.model<EmailVerificationDocument>("EmailVerification", emailVerificationSchema);
