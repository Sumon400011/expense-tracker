"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";

export function TransactionSubmit({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending}>
      <Icon name={pending ? "save" : label === "Delete" ? "trash" : label === "Save" ? "save" : "plus"} />
      {pending ? "Saving..." : label}
    </button>
  );
}
