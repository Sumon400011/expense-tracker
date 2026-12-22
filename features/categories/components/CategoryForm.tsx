"use client";

import { useActionState } from "react";
import { createCategoryAction, type CategoryActionState } from "@/features/categories/actions";
import { CategorySubmit } from "./CategorySubmit";
import { Icon } from "@/components/Icon";

const initialState: CategoryActionState = { ok: false, message: "" };

export function CategoryForm() {
  const [state, formAction] = useActionState(createCategoryAction, initialState);
  return (
    <form action={formAction} className="card card-body category-add-card mb-4">
      <div className="category-add-heading">
        <h2 className="h5 mb-0"><Icon name="plus" />Add category</h2>
      </div>
      {state.message && (
        <div className={`alert ${state.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {state.message}
        </div>
      )}
      <div className="category-add-grid">
        <div>
          <label className="form-label" htmlFor="category-name">Name</label>
          <input className="form-control" id="category-name" name="name" required maxLength={80} placeholder="e.g. Groceries" />
        </div>
        <div>
          <label className="form-label" htmlFor="category-type">Type</label>
          <select className="form-select" id="category-type" name="type" required defaultValue="expense">
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="category-color">Color</label>
          <input className="form-control form-control-color w-100" id="category-color" name="color" type="color" defaultValue="#64748b" required />
        </div>
        <div className="category-add-action">
          <CategorySubmit label="Create category" />
        </div>
      </div>
    </form>
  );
}
