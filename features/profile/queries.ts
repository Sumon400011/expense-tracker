import "server-only";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { User } from "@/models/User";

export async function getProfile() {
  const { userId } = await requireVerifiedSession();
  await connectDb();
  return User.findById(userId).select("name email openingBalance currency").lean();
}
