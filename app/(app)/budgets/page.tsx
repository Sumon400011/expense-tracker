import { requireVerifiedSession } from "@/lib/session";
import { dhakaCurrentMonth } from "@/lib/dates";
import { getBudgetPage } from "@/features/budgets/queries";
import { BudgetForm } from "@/features/budgets/components/BudgetForm";
import { BudgetList } from "@/features/budgets/components/BudgetList";
import { z } from "zod";
import { Icon } from "@/components/Icon";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/).optional();
export const instant = false;

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSession();
  const raw = await searchParams;
  const candidate = Array.isArray(raw.month) ? raw.month[0] : raw.month;
  const month = monthSchema.safeParse(candidate).success && candidate ? candidate : dhakaCurrentMonth();
  const { budgets, categories } = await getBudgetPage(month);
  return (
    <main className="container app-main">
      <div className="page-heading"><h1><Icon name="budgets" />Budgets</h1></div>
      <form className="card card-body mb-4" method="get">
        <label className="form-label" htmlFor="budget-month-selector">Month</label>
        <div className="d-flex gap-2">
          <input className="form-control" id="budget-month-selector" name="month" type="month" defaultValue={month} />
          <button className="btn btn-primary" type="submit"><Icon name="calendar" />View</button>
        </div>
      </form>
      <div className="row g-4">
        <div className="col-lg-4">
          <BudgetForm month={month} categories={categories.map((category) => ({
            _id: String(category._id),
            name: category.name,
          }))} />
        </div>
        <div className="col-lg-8">
          <BudgetList
            month={month}
            budgets={budgets.map((budget) => {
              const categoryId = budget.categoryId as unknown as
                | { _id: unknown; name: string; color: string }
                | null;
              return {
                _id: String(budget._id),
                categoryId: categoryId
                  ? {
                      _id: String(categoryId._id),
                      name: categoryId.name,
                      color: categoryId.color,
                    }
                  : null,
                month: budget.month,
                amount: budget.amount,
                spent: budget.spent,
              };
            })}
          />
        </div>
      </div>
    </main>
  );
}
