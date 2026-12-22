"use client";

import { useActionState } from "react";
import {
  changePasswordAction,
  updateProfileAction,
  type ProfileActionState,
} from "@/features/profile/actions";
import { ProfileSubmit } from "@/features/profile/components/ProfileSubmit";
import { Icon } from "@/components/Icon";

const initialState: ProfileActionState = { ok: false, message: "" };

export function ProfileForm({
  name,
  email,
  openingBalance,
}: {
  name: string;
  email: string;
  openingBalance: number;
}) {
  const [profileState, profileAction] = useActionState(updateProfileAction, initialState);
  const [passwordState, passwordAction] = useActionState(changePasswordAction, initialState);
  return (
    <div className="row g-4">
      <div className="col-lg-6">
        <form action={profileAction} className="card card-body h-100">
          <h2 className="h5"><Icon name="user" />Profile details</h2>
          {profileState.message && (
            <div className={`alert ${profileState.ok ? "alert-success" : "alert-danger"}`} role="alert">
              {profileState.message}
            </div>
          )}
          <div className="mb-3">
            <label className="form-label" htmlFor="profile-name">Name</label>
            <input className="form-control" id="profile-name" name="name" defaultValue={name} required minLength={2} maxLength={80} />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="profile-email">Email</label>
            <input className="form-control" id="profile-email" value={email} readOnly />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="opening-balance">Opening balance (BDT)</label>
            <input className="form-control" id="opening-balance" name="openingBalance" defaultValue={(openingBalance / 100).toFixed(2)} required />
          </div>
          <ProfileSubmit label="Save profile" />
        </form>
      </div>
      <div className="col-lg-6">
        <form action={passwordAction} className="card card-body h-100">
          <h2 className="h5"><Icon name="lock" />Change password</h2>
          {passwordState.message && (
            <div className={`alert ${passwordState.ok ? "alert-success" : "alert-danger"}`} role="alert">
              {passwordState.message}
            </div>
          )}
          <div className="mb-3">
            <label className="form-label" htmlFor="current-password">Current password</label>
            <input className="form-control" id="current-password" name="currentPassword" type="password" required autoComplete="current-password" />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="new-password">New password</label>
            <input className="form-control" id="new-password" name="newPassword" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
          </div>
          <ProfileSubmit label="Change password" />
        </form>
      </div>
    </div>
  );
}
