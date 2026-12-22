import mongoose, { InferSchemaType, Model } from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: ["income", "expense"], required: true },
    color: { type: String, required: true, default: "#64748b" },
  },
  { timestamps: false },
);

categorySchema.index(
  { userId: 1, type: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export type CategoryDocument = InferSchemaType<typeof categorySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Category =
  (mongoose.models.Category as Model<CategoryDocument>) ??
  mongoose.model<CategoryDocument>("Category", categorySchema);
