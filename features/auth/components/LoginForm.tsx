"use client";

import { useActionState } from "react";
import { loginAction, type AuthState } from "@/features/auth/actions";
import { AuthSubmit } from "@/features/auth/components/AuthSubmit";

const initialState: AuthState = { ok: false, message: "" };

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialState);
  return (
    <form action={formAction}>
      {state.message && (
        <div className="alert alert-danger" role="alert">{state.message}</div>
      )}
      <div className="mb-3">
        <label className="form-label" htmlFor="email">Email</label>
        <input className="form-control" id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="mb-4">
        <label className="form-label" htmlFor="password">Password</label>
        <input className="form-control" id="password" name="password" type="password" required autoComplete="current-password" />
      </div>
      <AuthSubmit label="Sign in" />
    </form>
  );
}
