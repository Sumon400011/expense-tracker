"use client";

import { useActionState } from "react";
import { upsertBudgetAction, type BudgetActionState } from "@/features/budgets/actions";
import { BudgetSubmit } from "@/features/budgets/components/BudgetSubmit";
import { Icon } from "@/components/Icon";

type Category = { _id: string; name: string };
const initialState: BudgetActionState = { ok: false, message: "" };

export function BudgetForm({ month, categories }: { month: string; categories: Category[] }) {
  const [state, formAction] = useActionState(upsertBudgetAction, initialState);
  return (
    <form action={formAction} className="card card-body h-100">
      <h2 className="h5"><Icon name="budgets" />Set monthly budget</h2>
      {state.message && (
        <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {state.message}
        </div>
      )}
      <div className="mb-3">
        <label className="form-label" htmlFor="budget-category">Category</label>
        <select className="form-select" id="budget-category" name="categoryId" required>
          {categories.map((category) => (
            <option key={String(category._id)} value={String(category._id)}>{category.name}</option>
          ))}
        </select>
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="budget-month">Month</label>
        <input className="form-control" id="budget-month" name="month" type="month" defaultValue={month} required />
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="budget-amount">Amount (BDT)</label>
        <input className="form-control" id="budget-amount" name="amount" inputMode="decimal" placeholder="0.00" required />
      </div>
      <BudgetSubmit label="Save budget" />
    </form>
  );
}
