import { getCachedCategories } from "@/lib/public-data";
import { buildCategoryMenuTree, type CategoryMenuItem } from "@/lib/category-hierarchy";
import { CategoryMenuClient } from "@/components/category-menu-client";

interface CategoryMenuProps {
  className?: string;
}

export async function CategoryMenu({ className }: CategoryMenuProps = {}) {
  let categories: CategoryMenuItem[] = [];
  try {
    const allCats = await getCachedCategories();
    categories = buildCategoryMenuTree(allCats).slice(0, 50);
  } catch (error) {
    console.warn("Could not load categories for menu.", error);
  }

  return <CategoryMenuClient categories={categories} className={className} />;
}
