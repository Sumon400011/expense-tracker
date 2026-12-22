import mongoose, { InferSchemaType, Model } from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amount: { type: Number, required: true, min: 1 },
    txnDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    note: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true },
);

transactionSchema.index({ userId: 1, txnDate: 1 });

export type TransactionDocument = InferSchemaType<typeof transactionSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Transaction =
  (mongoose.models.Transaction as Model<TransactionDocument>) ??
  mongoose.model<TransactionDocument>("Transaction", transactionSchema);
