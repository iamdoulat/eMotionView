"use client";

import type { CategoryMenuItem } from "@/lib/category-hierarchy";
import { CategoryMegaDropdown } from "@/components/category-mega-panel";

interface HeroAllCategoriesButtonProps {
  categories: CategoryMenuItem[];
}

export function HeroAllCategoriesButton({ categories }: HeroAllCategoriesButtonProps) {
  return (
    <CategoryMegaDropdown
      categories={categories}
      accent="blue"
      headerLabel="Browse All Categories"
      headerBgClassName="bg-blue-600 text-white"
      buttonClassName="px-3.5 py-1.5 text-xs sm:text-sm bg-blue-600 hover:bg-blue-700 active:scale-[0.98]"
    />
  );
}
