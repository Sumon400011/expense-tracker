"use client";

import { Icon } from "@/components/Icon";

export function DeleteAccountButton() {
  return (
    <button
      className="btn btn-danger"
      type="submit"
      onClick={(event) => {
        if (!window.confirm("Delete this account and all of its data permanently?")) {
          event.preventDefault();
        }
      }}
    >
      <Icon name="trash" />Delete account permanently
    </button>
  );
}
