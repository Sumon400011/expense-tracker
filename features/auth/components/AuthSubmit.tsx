"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";

export function AuthSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary w-100" type="submit" disabled={pending}>
      <Icon name={label.toLowerCase().includes("account") || label.toLowerCase().includes("register") ? "user" : label.toLowerCase().includes("reset") ? "key" : "lock"} />
      {pending ? "Saving..." : label}
    </button>
  );
}
