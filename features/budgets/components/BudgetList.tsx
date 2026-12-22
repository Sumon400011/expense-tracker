"use client";

import { useActionState } from "react";
import { formatPaisa } from "@/lib/money";
import {
  copyBudgetsAction,
  deleteBudgetAction,
  upsertBudgetAction,
  type BudgetActionState,
} from "@/features/budgets/actions";
import { BudgetSubmit } from "@/features/budgets/components/BudgetSubmit";

type Budget = {
  _id: string;
  categoryId: { _id: string; name: string; color: string } | null;
  month: string;
  amount: number;
  spent: number;
};

const initialState: BudgetActionState = { ok: false, message: "" };

export function BudgetList({ budgets, month }: { budgets: Budget[]; month: string }) {
  const [updateState, updateAction] = useActionState(upsertBudgetAction, initialState);
  const [deleteState, deleteAction] = useActionState(deleteBudgetAction, initialState);
  const [copyState, copyAction] = useActionState(copyBudgetsAction, initialState);
  return (
    <div>
      {[updateState.message, deleteState.message, copyState.message].filter(Boolean).map((message, index) => (
        <div className="alert alert-info" role="status" key={index}>{message}</div>
      ))}
      <form action={copyAction} className="card card-body mb-3 d-flex flex-row align-items-end gap-3">
        <input type="hidden" name="toMonth" value={month} />
        <div>
          <label className="form-label" htmlFor="copy-source">Copy last month into this month</label>
          <input className="form-control" id="copy-source" value={month} readOnly />
        </div>
        <BudgetSubmit label="Copy without overwriting" />
      </form>
      {budgets.length === 0 ? (
        <div className="card card-body text-secondary">No budgets set for this month.</div>
      ) : (
        <div className="vstack gap-3">
          {budgets.map((budget) => {
            const id = String(budget._id);
            const ratio = budget.amount ? budget.spent / budget.amount : 0;
            const status = ratio >= 1 ? "Over" : ratio >= 0.8 ? "Warning" : "On track";
            const progressClass = ratio >= 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-success";
            return (
              <article className="card card-body" key={id}>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <span className="rounded-circle d-inline-block" style={{ width: 14, height: 14, backgroundColor: budget.categoryId?.color ?? "#64748b" }} />
                    <strong>{budget.categoryId?.name ?? "Category"}</strong>
                  </div>
                  <span className={`badge ${ratio >= 1 ? "text-bg-danger" : ratio >= 0.8 ? "text-bg-warning" : "text-bg-success"}`}>{status}</span>
                </div>
                <div className="progress mb-3" role="progressbar" aria-label={`${budget.categoryId?.name ?? "Budget"} usage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(ratio * 100, 100))}>
                  <div className={`progress-bar ${progressClass}`} style={{ width: `${Math.min(ratio * 100, 100)}%` }} />
                </div>
                <div className="d-flex justify-content-between small text-secondary mb-3">
                  <span>Spent {formatPaisa(budget.spent)}</span>
                  <span>Budget {formatPaisa(budget.amount)}</span>
                </div>
                <form action={updateAction} className="row g-2 align-items-end">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="categoryId" value={budget.categoryId ? String(budget.categoryId._id) : ""} />
                  <input type="hidden" name="month" value={budget.month} />
                  <div className="col-sm-8">
                    <label className="form-label" htmlFor={`budget-${id}`}>Amount (BDT)</label>
                    <input className="form-control" id={`budget-${id}`} name="amount" defaultValue={(budget.amount / 100).toFixed(2)} required />
                  </div>
                  <div className="col-sm-4">
                    <BudgetSubmit label="Update" />
                  </div>
                </form>
                <form action={deleteAction} className="mt-2">
                  <input type="hidden" name="id" value={id} />
                  <BudgetSubmit label="Delete" className="btn btn-outline-danger btn-sm" />
                </form>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
