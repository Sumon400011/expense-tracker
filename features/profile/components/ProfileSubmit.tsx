"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";

export function ProfileSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      <Icon name={label.includes("password") ? "key" : "save"} />
      {pending ? "Saving..." : label}
    </button>
  );
}
