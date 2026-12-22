"use client";

import { useFormStatus } from "react-dom";
import { Icon } from "@/components/Icon";

export function CategorySubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      <Icon name={label === "Delete" ? "trash" : label === "Save" ? "save" : "plus"} />
      {pending ? "Saving..." : label}
    </button>
  );
}
