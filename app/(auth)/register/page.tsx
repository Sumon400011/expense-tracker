import Link from "next/link";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
import { env } from "@/lib/env";

export default function RegisterPage() {
  const inviteRequired = env.REGISTRATION_MODE === "invite";
  const modeText = env.REGISTRATION_MODE === "closed"
    ? "Registration is currently closed."
    : inviteRequired
      ? "An invite code is required."
      : "Registration is open.";
  return (
    <>
      <h1 className="h3 mb-4">Create account</h1>
      <p className="text-secondary">{modeText}</p>
      <RegisterForm inviteRequired={inviteRequired} />
      <p className="mt-3 mb-0"><Link href="/login">Already have an account? Sign in</Link></p>
    </>
  );
}
