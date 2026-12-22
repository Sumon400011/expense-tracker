import Link from "next/link";
import type { TransactionFilters as FilterValues } from "@/features/transactions/queries";
import { Icon } from "@/components/Icon";

type Category = { _id: string; name: string; type: "income" | "expense" };

export function TransactionFilters({
  filters,
  categories,
}: {
  filters: FilterValues;
  categories: Category[];
}) {
  return (
    <form className="card card-body transaction-filter mb-4" method="get">
      <div className="filter-grid">
        <div>
          <label className="form-label" htmlFor="dateFrom">From</label>
          <input className="form-control" id="dateFrom" name="dateFrom" type="date" defaultValue={filters.dateFrom || ""} />
        </div>
        <div>
          <label className="form-label" htmlFor="dateTo">To</label>
          <input className="form-control" id="dateTo" name="dateTo" type="date" defaultValue={filters.dateTo || ""} />
        </div>
        <div>
          <label className="form-label" htmlFor="type-filter">Type</label>
          <select className="form-select" id="type-filter" name="type" defaultValue={filters.type || ""}>
            <option value="">All</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="category-filter">Category</label>
          <select className="form-select" id="category-filter" name="categoryId" defaultValue={filters.categoryId || ""}>
            <option value="">All</option>
            {categories.map((category) => (
              <option key={category._id} value={category._id}>{category.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="search-filter">Text</label>
          <input className="form-control" id="search-filter" name="search" maxLength={100} defaultValue={filters.search || ""} />
        </div>
        <div>
          <label className="form-label" htmlFor="sort-filter">Sort</label>
          <select className="form-select" id="sort-filter" name="sort" defaultValue={filters.sort || "txnDate-desc"}>
            <option value="txnDate-desc">Newest date</option>
            <option value="txnDate-asc">Oldest date</option>
            <option value="amount-desc">Amount high</option>
            <option value="amount-asc">Amount low</option>
          </select>
        </div>
        <div className="filter-actions">
          <button className="btn btn-primary" type="submit"><Icon name="filter" />Apply</button>
          <Link className="btn btn-outline-secondary" href="/transactions"><Icon name="cancel" />Clear</Link>
        </div>
      </div>
    </form>
  );
}
