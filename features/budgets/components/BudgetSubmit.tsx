"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";

export function BudgetSubmit({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending}>
      <Icon name={label === "Delete" ? "trash" : label === "Copy without overwriting" ? "calendar" : label === "Update" ? "save" : "plus"} />
      {pending ? "Saving..." : label}
    </button>
  );
}
