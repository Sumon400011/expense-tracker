import { requireVerifiedSession } from "@/lib/session";
import { getCategories } from "@/features/categories/queries";
import { CategoryForm } from "@/features/categories/components/CategoryForm";
import { CategoryList } from "@/features/categories/components/CategoryList";
import { Icon } from "@/components/Icon";

export const instant = false;

export default async function CategoriesPage() {
  await requireVerifiedSession();
  const categories = await getCategories();
  return (
    <main className="container app-main">
      <div className="page-heading"><h1><Icon name="categories" />Categories</h1></div>
      <CategoryForm />
      <CategoryList categories={categories.map((category) => ({
        _id: String(category._id),
        name: category.name,
        type: category.type,
        color: category.color,
      }))} />
    </main>
  );
}
