import Link from "next/link";
import { RegisterForm } from "@/features/auth/components/RegisterForm";

export default function RegisterPage() {
  return (
    <>
      <h1 className="h3 mb-4">Create account</h1>
      <RegisterForm />
      <p className="mt-3 mb-0"><Link href="/login">Already have an account? Sign in</Link></p>
    </>
  );
}
