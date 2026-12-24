"use client";

import { useActionState } from "react";
import {
  createTelegramLinkAction,
  disconnectTelegramAction,
  type ProfileActionState,
  type TelegramLinkActionState,
} from "@/features/profile/actions";
import { Icon } from "@/components/Icon";

const linkInitial: TelegramLinkActionState = { ok: false, code: null, message: "" };
const disconnectInitial: ProfileActionState = { ok: false, message: "" };

export function TelegramConnection({
  connected,
  username,
}: {
  connected: boolean;
  username?: string;
}) {
  const [linkState, linkAction, linkPending] = useActionState(createTelegramLinkAction, linkInitial);
  const [disconnectState, disconnectAction, disconnectPending] = useActionState(disconnectTelegramAction, disconnectInitial);

  return (
    <div className="card card-body h-100">
      <h2 className="h5"><Icon name="transactions" />Telegram connection</h2>
      {connected ? (
        <>
          <p className="text-secondary mb-3">
            Connected{username ? ` as @${username}` : ""}. Expense messages are added to this account.
          </p>
          {disconnectState.message && (
            <div className={`alert ${disconnectState.ok ? "alert-success" : "alert-danger"}`} role="status">
              {disconnectState.message}
            </div>
          )}
          <form action={disconnectAction}>
            <button className="btn btn-outline-danger" type="submit" disabled={disconnectPending}>
              <Icon name="logout" />{disconnectPending ? "Disconnecting..." : "Disconnect Telegram"}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="text-secondary mb-3">
            Generate a temporary code, then send <code>/link CODE</code> to your Telegram bot.
          </p>
          <p className="small text-secondary mb-3">
            Telegram messages and transaction details may be processed by an AI service. See <a href="/privacy">Privacy</a>.
          </p>
          {linkState.message && (
            <div className={`alert ${linkState.ok ? "alert-success" : "alert-danger"}`} role="status">
              {linkState.message}
            </div>
          )}
          {linkState.code && (
            <div className="telegram-link-code" aria-live="polite">
              <span>Link code</span>
              <strong>{linkState.code}</strong>
            </div>
          )}
          <form action={linkAction}>
            <button className="btn btn-primary" type="submit" disabled={linkPending}>
              <Icon name="plus" />{linkPending ? "Generating..." : "Generate link code"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
