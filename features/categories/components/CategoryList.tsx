"use client";

import { useActionState } from "react";
import {
  deleteCategoryAction,
  updateCategoryAction,
  type CategoryActionState,
} from "@/features/categories/actions";
import { CategorySubmit } from "./CategorySubmit";
import { Icon } from "@/components/Icon";

type Category = {
  _id: string;
  name: string;
  type: "income" | "expense";
  color: string;
};

const initialState: CategoryActionState = { ok: false, message: "" };

export function CategoryList({ categories }: { categories: Category[] }) {
  const [deleteState, deleteAction] = useActionState(deleteCategoryAction, initialState);
  const [updateState, updateAction] = useActionState(updateCategoryAction, initialState);
  return (
    <section className="category-list-section">
      <h2 className="h5"><Icon name="categories" />Your categories</h2>
      {deleteState.message && (
        <div className={`alert ${deleteState.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {deleteState.message}
        </div>
      )}
      {updateState.message && (
        <div className={`alert ${updateState.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {updateState.message}
        </div>
      )}
      {categories.length === 0 ? (
        <p className="text-secondary mb-0">No categories yet.</p>
      ) : (
        <div className="category-card-grid">
          {categories.map((category) => {
            const id = String(category._id);
            const replacements = categories.filter(
              (item) => item.type === category.type && String(item._id) !== id,
            );
            return (
              <article className="category-card" key={id}>
                <div className="category-card-top">
                  <span className="category-color-dot" style={{ backgroundColor: category.color }} />
                  <strong className="category-card-name">{category.name}</strong>
                  <span className={`category-type-badge ${category.type}`}>{category.type}</span>
                </div>
                <form action={updateAction} className="category-edit-row">
                  <input type="hidden" name="id" value={id} />
                  <label className="visually-hidden" htmlFor={`name-${id}`}>Name</label>
                  <input className="form-control category-name-input" id={`name-${id}`} name="name" defaultValue={category.name} required maxLength={80} />
                  <label className="visually-hidden" htmlFor={`color-${id}`}>Color</label>
                  <input className="form-control form-control-color category-color-input" id={`color-${id}`} name="color" type="color" defaultValue={category.color} required />
                  <button className="btn btn-light category-save-button" type="submit" aria-label={`Save ${category.name}`}>
                    <Icon name="save" />Save
                  </button>
                </form>
                {replacements.length > 0 && (
                  <form action={deleteAction} className="category-delete-row">
                    <input type="hidden" name="id" value={id} />
                    <label className="visually-hidden" htmlFor={`replacement-${id}`}>Replace with</label>
                    <select className="form-select category-replacement-select" id={`replacement-${id}`} name="replacementId" required>
                      {replacements.map((replacement) => (
                        <option key={String(replacement._id)} value={String(replacement._id)}>
                          Replace with {replacement.name}
                        </option>
                      ))}
                    </select>
                    <button className="btn btn-outline-danger category-delete-button" type="submit" aria-label={`Delete ${category.name}`}>
                      <Icon name="trash" />Delete
                    </button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
