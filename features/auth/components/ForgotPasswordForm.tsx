"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type AuthState } from "@/features/auth/actions";
import { AuthSubmit } from "@/features/auth/components/AuthSubmit";

const initialState: AuthState = { ok: false, message: "" };

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, initialState);
  return (
    <form action={formAction}>
      {state.message && (
        <div className="alert alert-success" role="status">{state.message}</div>
      )}
      <div className="mb-4">
        <label className="form-label" htmlFor="email">Email</label>
        <input className="form-control" id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <AuthSubmit label="Send reset link" />
    </form>
  );
}
