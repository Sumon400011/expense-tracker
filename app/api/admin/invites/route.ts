import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { env } from "@/lib/env";
import { Invite } from "@/models/Invite";
import { getInviteCodeHint } from "@/lib/invite-control";

export async function POST(request: NextRequest) {
  if (!env.ADMIN_INVITE_SECRET) return NextResponse.json({ error: "Invite administration is not configured" }, { status: 404 });
  const authorization = request.headers.get("authorization");
  const received = authorization?.replace(/^Bearer\s+/i, "") || "";
  const expected = env.ADMIN_INVITE_SECRET;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
  return NextResponse.json({ code }, { status: 201 });
}
