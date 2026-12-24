import { connectDb } from "@/lib/db";
import { EmailVerification } from "@/models/EmailVerification";
import { User } from "@/models/User";
import crypto from "node:crypto";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.token) ? params.token[0] : params.token;
  let message = "The verification link is invalid or expired.";
  if (raw) {
    await connectDb();
    const tokenHash = crypto.createHash("sha256").update(raw).digest("hex");
    const existing = await EmailVerification.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (existing) {
      if (existing.usedAt) {
        const user = await User.findById(existing.userId).select("emailVerifiedAt").lean();
        if (user?.emailVerifiedAt) message = "Email is already verified. You can sign in.";
      } else {
        const verification = await EmailVerification.findOneAndUpdate(
          { _id: existing._id, usedAt: null, expiresAt: { $gt: new Date() } },
          { $set: { usedAt: new Date() } },
          { new: true },
        );
        if (verification) {
          await User.updateOne(
            { _id: verification.userId },
            { $set: { emailVerifiedAt: new Date() } },
          );
          message = "Email verified. You can now sign in.";
        }
      }
    }
  }
  return (
    <main className="container app-auth">
      <div className="card card-body">
        <h1 className="h4">Email verification</h1>
        <p className="mb-0">{message}</p>
      </div>
    </main>
  );
}
