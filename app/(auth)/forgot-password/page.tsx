import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/components/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="h3 mb-4">Forgot password</h1>
      <ForgotPasswordForm />
      <p className="mt-3 mb-0"><Link href="/login">Back to sign in</Link></p>
    </>
  );
}
