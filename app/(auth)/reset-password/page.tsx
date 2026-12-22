import Link from "next/link";
import { z } from "zod";
import { ResetPasswordForm } from "@/features/auth/components/ResetPasswordForm";

const searchSchema = z.object({
  token: z.string().min(32).max(256).optional(),
});

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = searchSchema.safeParse(await searchParams);
  if (!parsed.success || !parsed.data.token) {
    return (
      <>
        <h1 className="h3 mb-3">Invalid reset link</h1>
        <p>The reset link is missing or invalid.</p>
        <Link href="/forgot-password">Request a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="h3 mb-4">Reset password</h1>
      <ResetPasswordForm token={parsed.data.token} />
    </>
  );
}
