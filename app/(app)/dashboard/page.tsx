import { requireVerifiedSession } from "@/lib/session";
import { dhakaCurrentMonth } from "@/lib/dates";
import { formatPaisa } from "@/lib/money";
import { getDashboard } from "@/features/dashboard/queries";
import { dashboardSchema } from "@/features/dashboard/schema";
import { CategoryDoughnut, TrendChart } from "@/features/dashboard/components/DashboardCharts";
import { Icon } from "@/components/Icon";

export const instant = false;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSession();
  const raw = await searchParams;
  const value = (key: string) => Array.isArray(raw[key]) ? raw[key][0] : raw[key];
  const month = dashboardSchema.shape.month.safeParse(value("month")).success
    ? String(value("month"))
    : dhakaCurrentMonth();
  const dateFrom = typeof value("dateFrom") === "string" ? value("dateFrom") : undefined;
  const dateTo = typeof value("dateTo") === "string" ? value("dateTo") : undefined;
  const data = await getDashboard(month, dateFrom, dateTo);
  return (
    <main className="container app-main">
      <div className="page-heading d-flex flex-wrap justify-content-between align-items-end gap-3">
        <h1 className="h3 mb-0"><Icon name="dashboard" />Dashboard</h1>
        <form className="d-flex gap-2" method="get">
          <label className="visually-hidden" htmlFor="dashboard-month">Month</label>
          <input className="form-control" id="dashboard-month" name="month" type="month" defaultValue={month} />
          <button className="btn btn-primary" type="submit"><Icon name="calendar" />View</button>
        </form>
      </div>
      <div className="row g-3 mb-4">
        {[
          ["Income", data.income, "text-success"],
          ["Expense", data.expense, "text-danger"],
          ["Monthly net", data.net, data.net >= 0 ? "text-success" : "text-danger"],
          ["Running balance", data.runningBalance, data.runningBalance >= 0 ? "text-success" : "text-danger"],
        ].map(([label, amount, color]) => (
          <div className="col-sm-6 col-xl-3" key={String(label)}>
            <div className="card card-body metric-card h-100">
              <div className="metric-label">{label}</div>
              <strong className={`metric-value ${color}`}>{formatPaisa(Number(amount))}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="row g-4 mb-4">
        <div className="col-lg-5">
          <div className="card card-body h-100">
            <h2 className="h5"><Icon name="categories" />Expense categories</h2>
            <div style={{ height: 260 }}>
              <CategoryDoughnut categories={data.categoryTotals} />
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card card-body h-100">
            <h2 className="h5"><Icon name="report" />6-month trend</h2>
            <div style={{ height: 260 }}>
              <TrendChart rows={data.monthTrend} />
            </div>
          </div>
        </div>
      </div>
      <div className="row g-4">
        <div className="col-lg-7">
          <div className="card card-body">
            <h2 className="h5"><Icon name="transactions" />Recent transactions</h2>
            {data.recent.length === 0 ? (
              <p className="text-secondary mb-0">No transactions yet.</p>
            ) : (
              <div className="list-group list-group-flush">
                {data.recent.map((transaction) => (
                  <div className="list-group-item d-flex justify-content-between px-0" key={String(transaction._id)}>
                    <div>
                      <strong>{transaction.note || "Transaction"}</strong>
                      <div className="small text-secondary">{transaction.txnDate}</div>
                    </div>
                    <strong className={transaction.type === "income" ? "text-success" : "text-danger"}>
                      {transaction.type === "income" ? "+" : "-"}{formatPaisa(transaction.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card card-body">
            <h2 className="h5"><Icon name="budgets" />Budget alerts</h2>
            {data.budgetAlerts.length === 0 ? (
              <p className="text-secondary mb-0">No budget warnings.</p>
            ) : (
              data.budgetAlerts.map((budget) => (
                <div className="mb-3" key={budget.name}>
                  <div className="d-flex justify-content-between">
                    <strong>{budget.name}</strong>
                    <span className={budget.ratio >= 1 ? "text-danger" : "text-warning"}>{budget.ratio >= 1 ? "Over" : "Warning"}</span>
                  </div>
                  <div className="small text-secondary">{formatPaisa(budget.spent)} of {formatPaisa(budget.amount)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <div className="card card-body mt-4">
        <h2 className="h5"><Icon name="report" />Date-range report</h2>
        <form className="row g-2 align-items-end" method="get">
          <input type="hidden" name="month" value={month} />
          <div className="col-sm-4">
            <label className="form-label" htmlFor="report-from">From</label>
            <input className="form-control" id="report-from" name="dateFrom" type="date" defaultValue={dateFrom} />
          </div>
          <div className="col-sm-4">
            <label className="form-label" htmlFor="report-to">To</label>
            <input className="form-control" id="report-to" name="dateTo" type="date" defaultValue={dateTo} />
          </div>
          <div className="col-sm-4">
            <button className="btn btn-primary" type="submit"><Icon name="filter" />Run report</button>
          </div>
        </form>
        {dateFrom && dateTo && (
          <div className="d-flex gap-4 mt-3">
            <strong className="text-success">Income {formatPaisa(data.rangeIncome)}</strong>
            <strong className="text-danger">Expense {formatPaisa(data.rangeExpense)}</strong>
            <strong>Net {formatPaisa(data.rangeIncome - data.rangeExpense)}</strong>
          </div>
        )}
      </div>
    </main>
  );
}
