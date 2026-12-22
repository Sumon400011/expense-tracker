import "server-only";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { Category } from "@/models/Category";

export async function getCategories() {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  return Category.find({ userId })
    .sort({ type: 1, name: 1 })
    .lean();
}
