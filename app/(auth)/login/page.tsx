import Link from "next/link";
import { LoginForm } from "@/features/auth/components/LoginForm";

export default function LoginPage() {
  return (
    <>
      <h1 className="h3 mb-4">Sign in</h1>
      <LoginForm />
      <div className="d-flex justify-content-between mt-3">
        <Link href="/register">Create account</Link>
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
    </>
  );
}
