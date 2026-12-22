"use client";

import { useActionState } from "react";
import { resetPasswordAction, type AuthState } from "@/features/auth/actions";
import { AuthSubmit } from "@/features/auth/components/AuthSubmit";

const initialState: AuthState = { ok: false, message: "" };

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, initialState);
  return (
    <form action={formAction}>
      <input type="hidden" name="token" value={token} />
      {state.message && (
        <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role={state.ok ? "status" : "alert"}>
          {state.message}
        </div>
      )}
      <div className="mb-4">
        <label className="form-label" htmlFor="password">New password</label>
        <input className="form-control" id="password" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
      </div>
      <AuthSubmit label="Reset password" />
    </form>
  );
}
