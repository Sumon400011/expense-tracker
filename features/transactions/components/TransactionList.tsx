"use client";

import { Fragment, useActionState, useEffect, useState } from "react";
import { formatPaisa } from "@/lib/money";
import {
  deleteTransactionAction,
  updateTransactionAction,
  type TransactionActionState,
} from "@/features/transactions/actions";
import { TransactionSubmit } from "@/features/transactions/components/TransactionSubmit";
import { Icon } from "@/components/Icon";

type Category = { _id: string; name: string; type: "income" | "expense" };
type TransactionItem = {
  _id: string;
  type: "income" | "expense";
  categoryId: Category | null;
  amount: number;
  txnDate: string;
  note: string;
};

const initialState: TransactionActionState = { ok: false, message: "" };

export function TransactionList({
  transactions,
  categories,
}: {
  transactions: TransactionItem[];
  categories: Category[];
}) {
  const [updateState, updateAction] = useActionState(updateTransactionAction, initialState);
  const [deleteState, deleteAction] = useActionState(deleteTransactionAction, initialState);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editType, setEditType] = useState<"income" | "expense">("expense");

  useEffect(() => {
    if (updateState.ok) setEditingId(null);
  }, [updateState]);

  return (
    <div className="transaction-list">
      {updateState.message && (
        <div className={`alert ${updateState.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {updateState.message}
        </div>
      )}
      {deleteState.message && (
        <div className={`alert ${deleteState.ok ? "alert-success" : "alert-danger"}`} role="alert">
          {deleteState.message}
        </div>
      )}
      {transactions.length === 0 ? (
        <div className="card card-body text-secondary">No transactions match these filters.</div>
      ) : (
        <div className="card table-card">
          <div className="table-responsive">
            <table className="table transaction-table align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Category</th>
                  <th scope="col">Note</th>
                  <th scope="col">Type</th>
                  <th scope="col" className="text-end">Amount</th>
                  <th scope="col" className="text-end actions-column">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => {
                  const id = transaction._id;
                  const isEditing = editingId === id;
                  const matchingCategories = categories.filter((category) => category.type === (isEditing ? editType : transaction.type));

                  return (
                    <Fragment key={id}>
                      <tr className={isEditing ? "editing-row" : ""}>
                        <td data-label="Date" className="text-nowrap">{transaction.txnDate}</td>
                        <td data-label="Category">
                          <span className="category-cell">
                            {transaction.categoryId?.name ?? "Uncategorized"}
                          </span>
                        </td>
                        <td data-label="Note" className="note-cell">{transaction.note || "—"}</td>
                        <td data-label="Type">
                          <span className={`type-badge ${transaction.type}`}>
                            {transaction.type}
                          </span>
                        </td>
                        <td data-label="Amount" className="text-end">
                          <strong className={transaction.type === "income" ? "text-success" : "text-danger"}>
                            {transaction.type === "income" ? "+" : "-"}{formatPaisa(transaction.amount)}
                          </strong>
                        </td>
                        <td data-label="Actions" className="text-end">
                          <div className="table-actions">
                            {!isEditing && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() => {
                                  setEditingId(id);
                                  setEditType(transaction.type);
                                }}
                              >
                                <Icon name="edit" />Edit
                              </button>
                            )}
                            <form action={deleteAction} className="d-inline">
                              <input type="hidden" name="id" value={id} />
                              <TransactionSubmit label="Delete" className="btn btn-sm btn-outline-danger" />
                            </form>
                          </div>
                        </td>
                      </tr>
                      {isEditing && (
                        <tr key={`${id}-edit`} className="edit-form-row">
                          <td colSpan={6}>
                            <form action={updateAction} className="edit-form">
                              <input type="hidden" name="id" value={id} />
                              <div className="row g-3 align-items-end">
                                <div className="col-sm-6 col-lg-2">
                                  <label className="form-label" htmlFor={`type-${id}`}>Type</label>
                                  <select
                                    className="form-select"
                                    id={`type-${id}`}
                                    name="type"
                                    defaultValue={transaction.type}
                                    onChange={(event) => setEditType(event.target.value as "income" | "expense")}
                                  >
                                    <option value="expense">Expense</option>
                                    <option value="income">Income</option>
                                  </select>
                                </div>
                                <div className="col-sm-6 col-lg-2">
                                  <label className="form-label" htmlFor={`category-${id}`}>Category</label>
                                  <select
                                    className="form-select"
                                    id={`category-${id}`}
                                    name="categoryId"
                                    defaultValue={transaction.categoryId?._id ?? ""}
                                    key={`${id}-${editType}`}
                                  >
                                    {matchingCategories.map((category) => (
                                      <option key={category._id} value={category._id}>{category.name}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="col-sm-6 col-lg-2">
                                  <label className="form-label" htmlFor={`amount-${id}`}>Amount</label>
                                  <input
                                    className="form-control"
                                    id={`amount-${id}`}
                                    name="amount"
                                    defaultValue={(transaction.amount / 100).toFixed(2)}
                                    inputMode="decimal"
                                    required
                                  />
                                </div>
                                <div className="col-sm-6 col-lg-2">
                                  <label className="form-label" htmlFor={`date-${id}`}>Date</label>
                                  <input
                                    className="form-control"
                                    id={`date-${id}`}
                                    name="txnDate"
                                    type="date"
                                    defaultValue={transaction.txnDate}
                                    required
                                  />
                                </div>
                                <div className="col-lg-2">
                                  <label className="form-label" htmlFor={`note-${id}`}>Note</label>
                                  <input
                                    className="form-control"
                                    id={`note-${id}`}
                                    name="note"
                                    defaultValue={transaction.note}
                                    maxLength={500}
                                  />
                                </div>
                                <div className="col-lg-2">
                                  <div className="edit-actions">
                                    <TransactionSubmit label="Save" />
                                    <button type="button" className="btn btn-light" onClick={() => setEditingId(null)}>
                                      <Icon name="cancel" />Cancel
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </form>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
