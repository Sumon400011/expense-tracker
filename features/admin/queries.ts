import "server-only";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { isAdminUser } from "@/lib/admin";
import { Invite } from "@/models/Invite";

export async function requireInviteAdmin() {
  const session = await requireVerifiedSession();
  if (!isAdminUser(session.user)) throw new Error("FORBIDDEN");
  await connectDb();
  return session;
}

export async function getInvites() {
  await requireInviteAdmin();
  return Invite.find({})
    .sort({ createdAt: -1 })
    .select("_id createdAt usedAt")
    .lean();
}
