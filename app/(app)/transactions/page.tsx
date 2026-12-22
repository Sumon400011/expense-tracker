import { requireVerifiedSession } from "@/lib/session";
import {
  getTransactionCategories,
  getTransactions,
  type TransactionFilters as FilterValues,
} from "@/features/transactions/queries";
import { TransactionForm } from "@/features/transactions/components/TransactionForm";
import { TransactionFilters } from "@/features/transactions/components/TransactionFilters";
import { TransactionList } from "@/features/transactions/components/TransactionList";
import { Icon } from "@/components/Icon";

export const instant = false;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSession();
  const raw = await searchParams;
  const normalized = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  let result;
  try {
    result = await getTransactions(normalized);
  } catch {
    result = await getTransactions({});
  }
  const categories = await getTransactionCategories();
  const filters = result.filters as FilterValues;

  const makePageUrl = (page: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(normalized)) {
      if (typeof value === "string" && value) params.set(key, value);
    }
    params.set("page", String(page));
    return `/transactions?${params.toString()}`;
  };
  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries(normalized)) {
    if (typeof value === "string" && value) exportParams.set(key, value);
  }

  return (
    <main className="container app-main">
      <div className="page-heading d-flex justify-content-between align-items-center">
        <h1>Transactions</h1>
        <a
          className="btn btn-outline-primary"
          href={`/api/export/transactions${exportParams.toString() ? `?${exportParams.toString()}` : ""}`}
        >
          <Icon name="download" />Export CSV
        </a>
      </div>
      <div className="row g-4">
        <div className="col-lg-9">
          <TransactionFilters
            filters={filters}
            categories={categories.map((category) => ({
              _id: String(category._id),
              name: category.name,
              type: category.type,
            }))}
          />
          <TransactionList
            transactions={result.transactions.map((transaction) => {
          const categoryId = transaction.categoryId as unknown as
            | { _id: unknown; name: string; type: "income" | "expense" }
            | null;
          return {
            _id: String(transaction._id),
            type: transaction.type,
            categoryId: categoryId
              ? {
                  _id: String(categoryId._id),
                  name: categoryId.name,
                  type: categoryId.type,
                }
              : null,
            amount: transaction.amount,
            txnDate: transaction.txnDate,
            note: transaction.note,
          };
            })}
            categories={categories.map((category) => ({
              _id: String(category._id),
              name: category.name,
              type: category.type,
            }))}
          />
          {result.pageCount > 1 && (
            <nav className="mt-4" aria-label="Transaction pages">
              <ul className="pagination">
                {Array.from({ length: result.pageCount }, (_, index) => index + 1).map((page) => (
                  <li className={`page-item ${page === filters.page ? "active" : ""}`} key={page}>
                    <a className="page-link" href={makePageUrl(page)}>{page}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        <aside className="col-lg-3">
          <TransactionForm categories={categories.map((category) => ({
            _id: String(category._id),
            name: category.name,
            type: category.type,
          }))} />
        </aside>
      </div>
    </main>
  );
}
