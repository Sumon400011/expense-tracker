import mongoose, { InferSchemaType, Model } from "mongoose";

const budgetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    amount: { type: Number, required: true, min: 1 },
  },
  { timestamps: false },
);

budgetSchema.index(
  { userId: 1, categoryId: 1, month: 1 },
  { unique: true },
);

export type BudgetDocument = InferSchemaType<typeof budgetSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Budget =
  (mongoose.models.Budget as Model<BudgetDocument>) ??
  mongoose.model<BudgetDocument>("Budget", budgetSchema);
