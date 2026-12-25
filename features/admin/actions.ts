"use server";

import "server-only";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { connectDb } from "@/lib/db";
import { requireVerifiedSession } from "@/lib/session";
import { isAdminUser } from "@/lib/admin";
import { Invite } from "@/models/Invite";
import { getInviteCodeHint } from "@/lib/invite-control";

export type CreateInviteState =
  | { ok: true; code: string; message: string }
  | { ok: false; code: null; message: string };

async function requireAdmin() {
  const session = await requireVerifiedSession();
  if (!isAdminUser(session.user)) throw new Error("FORBIDDEN");
}

export async function createInviteAction(
  _previous: CreateInviteState,
): Promise<CreateInviteState> {
  try {
    await requireAdmin();
  } catch {
    return { ok: false, code: null, message: "Administrator access required." };
  }
  await connectDb();
  const code = crypto.randomBytes(12).toString("base64url");
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");
  await Invite.create({
    codeHash,
    codeHint: getInviteCodeHint(code),
    createdAt: new Date(),
    usedBy: null,
    usedAt: null,
  });
  revalidatePath("/admin/invites");
  return { ok: true, code, message: "Invite code created. Copy and send it once." };
}

export async function revokeInviteAction(formData: FormData): Promise<void> {
  await requireAdmin();
  await connectDb();
  const id = String(formData.get("id") || "");
  if (/^[a-f\d]{24}$/i.test(id)) {
    await Invite.deleteOne({ _id: id, usedAt: null });
  }
  revalidatePath("/admin/invites");
}
