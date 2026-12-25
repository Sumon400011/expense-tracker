"use client";

import { useActionState } from "react";
import { createInviteAction, revokeInviteAction, type CreateInviteState } from "@/features/admin/actions";

const initialState: CreateInviteState = { ok: false, code: null, message: "" };

export type InviteRow = {
  _id: unknown;
  codeHint?: string;
  createdAt: Date;
  usedBy?: { name?: string; email?: string } | null;
  usedAt: Date | null;
};

export function InviteManager({ invites }: { invites: InviteRow[] }) {
  const [createState, createAction, creating] = useActionState(createInviteAction, initialState);

  return (
    <div className="card card-body">
      <h1 className="h4">Invite codes</h1>
      <p className="text-secondary">Create one-time registration codes for invite-only registration.</p>
      {createState.message && (
        <div className={`alert ${createState.ok ? "alert-success" : "alert-danger"}`} role="status">
          {createState.message}
          {createState.code && (
            <div className="mt-2">
              <strong className="user-select-all">{createState.code}</strong>
            </div>
          )}
        </div>
      )}
      <form action={createAction} className="mb-4">
        <button className="btn btn-primary" type="submit" disabled={creating}>
          {creating ? "Creating..." : "Create invite code"}
        </button>
      </form>
      {invites.length === 0 ? (
        <p className="text-secondary mb-0">No invite codes created.</p>
      ) : (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead><tr><th>Code</th><th>Created</th><th>Status / used by</th><th></th></tr></thead>
            <tbody>
              {invites.map((invite) => (
                <tr key={String(invite._id)}>
                  <td>
                    {invite.codeHint
                      ? <code>…{invite.codeHint}</code>
                      : <span className="text-secondary">Legacy invite</span>}
                  </td>
                  <td>{new Date(invite.createdAt).toLocaleString()}</td>
                  <td>
                    {invite.usedAt ? (
                      <>
                        <strong>Used</strong>
                        {invite.usedBy?.name && <div>{invite.usedBy.name}</div>}
                        {invite.usedBy?.email && <div className="small text-secondary">{invite.usedBy.email}</div>}
                        {invite.usedAt && <div className="small text-secondary">{new Date(invite.usedAt).toLocaleString()}</div>}
                      </>
                    ) : "Unused"}
                  </td>
                  <td>
                    {!invite.usedAt && (
                      <form action={revokeInviteAction}>
                        <input type="hidden" name="id" value={String(invite._id)} />
                        <button className="btn btn-sm btn-outline-danger" type="submit">Revoke</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
