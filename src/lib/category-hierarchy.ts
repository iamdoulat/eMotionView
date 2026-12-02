import type { Category } from "@/lib/placeholder-data";

export interface CategoryTreeNode {
  category: Category;
  id: string;
  depth: number;
  parentChain: Category[];
  childCount: number;
}

export interface CategoryMenuItem {
  id: string;
  name: string;
  permalink: string;
  href: string;
  image?: string;
  children: CategoryMenuItem[];
}

/**
 * Normalizes a category document identifier (`id` or MongoDB `_id`).
 */
export function getCategoryId(cat: Partial<Category> & { _id?: string }): string {
  return String(cat.id || cat._id || cat.permalink || "");
}

function sortCategories(a: Category, b: Category): number {
  const orderA = Number(a.order ?? 0);
  const orderB = Number(b.order ?? 0);
  if (orderA !== orderB) return orderA - orderB;
  return (a.name || "").localeCompare(b.name || "");
}

function groupCategoriesByParent(categories: Category[]) {
  const byId = new Map<string, Category>();
  for (const cat of categories) {
    const id = getCategoryId(cat);
    if (id) byId.set(id, { ...cat, id });
  }

  const childrenByParent = new Map<string | null, Category[]>();
  for (const cat of byId.values()) {
    const id = getCategoryId(cat);
    const rawParentId = cat.parentId ? String(cat.parentId) : null;
    // Treat self-parenting or missing parents as top-level roots so no categories disappear
    const resolvedParentId =
      rawParentId && rawParentId !== id && byId.has(rawParentId) ? rawParentId : null;

    const siblings = childrenByParent.get(resolvedParentId) ?? [];
    siblings.push(cat);
    childrenByParent.set(resolvedParentId, siblings);
  }

  for (const list of childrenByParent.values()) {
    list.sort(sortCategories);
  }

  return { byId, childrenByParent };
}

/**
 * Builds a depth-first flattened hierarchy where each parent category
 * is immediately followed by its sorted child sub-categories.
 */
export function buildCategoryHierarchy(categories: Category[]): CategoryTreeNode[] {
  if (!Array.isArray(categories) || categories.length === 0) return [];

  const { byId, childrenByParent } = groupCategoriesByParent(categories);
  const result: CategoryTreeNode[] = [];
  const visited = new Set<string>();

  const visit = (cat: Category, depth: number, parentChain: Category[]) => {
    const id = getCategoryId(cat);
    if (!id || visited.has(id)) return;
    visited.add(id);

    const children = childrenByParent.get(id) ?? [];
    result.push({
      category: cat,
      id,
      depth,
      parentChain,
      childCount: children.length,
    });

    const nextChain = [...parentChain, cat];
    for (const child of children) {
      visit(child, depth + 1, nextChain);
    }
  };

  for (const root of childrenByParent.get(null) ?? []) {
    visit(root, 0, []);
  }

  // Fallback for any disconnected cycles
  for (const cat of Array.from(byId.values()).sort(sortCategories)) {
    const id = getCategoryId(cat);
    if (!visited.has(id)) {
      visit(cat, 0, []);
    }
  }

  return result;
}

/**
 * Builds a nested top-level menu tree (`showInMenu !== false`) so storefront
 * category menus display only Main Categories while exposing Sub-Categories
 * under `.children` for hover mega-menu flyouts.
 */
export function buildCategoryMenuTree(
  categories: Category[],
  options?: { includeHidden?: boolean }
): CategoryMenuItem[] {
  if (!Array.isArray(categories) || categories.length === 0) return [];

  const filtered = options?.includeHidden
    ? categories
    : categories.filter((c) => c.showInMenu !== false);

  const { childrenByParent } = groupCategoriesByParent(filtered);
  const visited = new Set<string>();

  const toMenuItem = (cat: Category): CategoryMenuItem => {
    const id = getCategoryId(cat);
    visited.add(id);
    const childCats = (childrenByParent.get(id) ?? []).filter(
      (child) => !visited.has(getCategoryId(child))
    );
    return {
      id,
      name: cat.name,
      permalink: cat.permalink || "",
      href: `/category/${cat.permalink || ""}`,
      image: cat.image || undefined,
      children: childCats.map(toMenuItem),
    };
  };

  return (childrenByParent.get(null) ?? []).map(toMenuItem);
}

/**
 * Filters hierarchy nodes by search query while preserving ancestor rows
 * so matched sub-categories remain visibly nested under their parents.
 */
export function filterCategoryHierarchy(
  nodes: CategoryTreeNode[],
  searchQuery: string
): CategoryTreeNode[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return nodes;

  const keepIds = new Set<string>();
  for (const node of nodes) {
    const { category, id, parentChain } = node;
    const matches =
      Boolean(category.name?.toLowerCase().includes(q)) ||
      Boolean(category.permalink?.toLowerCase().includes(q)) ||
      Boolean(category.description?.toLowerCase().includes(q)) ||
      Boolean(category.parentName?.toLowerCase().includes(q));

    if (matches) {
      keepIds.add(id);
      for (const ancestor of parentChain) {
        const ancestorId = getCategoryId(ancestor);
        if (ancestorId) keepIds.add(ancestorId);
      }
    }
  }

  return nodes.filter((node) => keepIds.has(node.id));
}

/**
 * Returns a Set containing `rootId` and all descendant category IDs
 * to prevent circular parent references when editing or deleting.
 */
export function getDescendantCategoryIds(categories: Category[], rootId: string): Set<string> {
  const result = new Set<string>();
  if (!rootId) return result;

  const queue: string[] = [String(rootId)];
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (result.has(currentId)) continue;
    result.add(currentId);

    for (const cat of categories) {
      const id = getCategoryId(cat);
      if (cat.parentId && String(cat.parentId) === currentId && id && !result.has(id)) {
        queue.push(id);
      }
    }
  }

  return result;
}
