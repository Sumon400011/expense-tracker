"use client";

import { useActionState } from "react";
import {
  resendEmailVerificationAction,
  type ProfileActionState,
} from "@/features/profile/actions";

const initialState: ProfileActionState = { ok: false, message: "" };

export function EmailVerification({ verified }: { verified: boolean }) {
  const [state, formAction, pending] = useActionState(
    resendEmailVerificationAction,
    initialState,
  );

  return (
    <div className="card card-body h-100">
      <h2 className="h5">Email verification</h2>
      {verified ? (
        <p className="text-success mb-0">Your email address is verified.</p>
      ) : (
        <>
          <p className="text-secondary">
            Your email is not verified. Verify it before linking Telegram.
          </p>
          {state.message && (
            <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role="status">
              {state.message}
            </div>
          )}
          <form action={formAction}>
            <button className="btn btn-outline-primary" type="submit" disabled={pending}>
              {pending ? "Sending..." : "Send verification email"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
