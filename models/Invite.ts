import mongoose, { InferSchemaType, Model } from "mongoose";

const inviteSchema = new mongoose.Schema(
  {
    codeHash: { type: String, required: true, unique: true, index: true },
    codeHint: { type: String, required: false, maxlength: 16, default: "" },
    createdAt: { type: Date, required: true, default: Date.now },
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    usedAt: { type: Date, default: null },
  },
);

export type InviteDocument = InferSchemaType<typeof inviteSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Invite =
  (mongoose.models.Invite as Model<InviteDocument>) ??
  mongoose.model<InviteDocument>("Invite", inviteSchema);
