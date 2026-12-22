"use client";

import { useActionState, useState } from "react";
import { dhakaToday } from "@/lib/dates";
import {
  createTransactionAction,
  type TransactionActionState,
} from "@/features/transactions/actions";
import { TransactionSubmit } from "@/features/transactions/components/TransactionSubmit";
import { Icon } from "@/components/Icon";

type Category = { _id: string; name: string; type: "income" | "expense" };

const initialState: TransactionActionState = { ok: false, message: "" };

export function TransactionForm({ categories }: { categories: Category[] }) {
  const [state, formAction] = useActionState(createTransactionAction, initialState);
  const [type, setType] = useState<"income" | "expense">("expense");
  const matchingCategories = categories.filter((category) => category.type === type);
  return (
    <form action={formAction} className="card card-body h-100">
      <h2 className="h5"><Icon name="plus" />Add transaction</h2>
      {state.message && (
        <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {state.message}
        </div>
      )}
      <div className="row g-3">
        <div className="col-12">
          <label className="form-label" htmlFor="txn-type">Type</label>
          <select className="form-select" id="txn-type" name="type" value={type} onChange={(event) => setType(event.target.value as "income" | "expense")} required>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="txn-category">Category</label>
          <select className="form-select" id="txn-category" name="categoryId" required>
            {matchingCategories.map((category) => (
              <option key={String(category._id)} value={String(category._id)}>{category.name}</option>
            ))}
          </select>
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="txn-amount">Amount (BDT)</label>
          <input className="form-control" id="txn-amount" name="amount" inputMode="decimal" placeholder="0.00" required />
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="txn-date">Date</label>
          <input className="form-control" id="txn-date" name="txnDate" type="date" defaultValue={dhakaToday()} required />
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="txn-note">Note</label>
          <textarea className="form-control" id="txn-note" name="note" maxLength={500} rows={2} />
        </div>
      </div>
      <div className="mt-3">
        <TransactionSubmit label="Create transaction" />
      </div>
    </form>
  );
}
