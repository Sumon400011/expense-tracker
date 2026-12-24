"use client";

import { useActionState } from "react";
import { registerAction, type AuthState } from "@/features/auth/actions";
import { AuthSubmit } from "@/features/auth/components/AuthSubmit";

const initialState: AuthState = { ok: false, message: "" };

export function RegisterForm({ inviteRequired = false }: { inviteRequired?: boolean }) {
  const [state, formAction] = useActionState(registerAction, initialState);
  return (
    <form action={formAction}>
      {state.message && (
        <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {state.message}
        </div>
      )}
      <div className="mb-3">
        <label className="form-label" htmlFor="name">Name</label>
        <input className="form-control" id="name" name="name" required minLength={2} maxLength={80} />
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="email">Email</label>
        <input className="form-control" id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="inviteCode">
          Invite code {inviteRequired && <span className="text-danger">(required)</span>}
        </label>
        <input
          className="form-control"
          id="inviteCode"
          name="inviteCode"
          maxLength={128}
          autoComplete="off"
          required={inviteRequired}
        />
      </div>
      <div className="mb-4">
        <label className="form-label" htmlFor="password">Password</label>
        <input className="form-control" id="password" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
      </div>
      <AuthSubmit label="Create account" />
    </form>
  );
}
