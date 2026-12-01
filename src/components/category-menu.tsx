import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { getCachedCategories } from "@/lib/public-data";
import type { Category } from "@/lib/placeholder-data";
import { cn } from "@/lib/utils";

interface CategoryMenuProps {
    className?: string;
}

export async function CategoryMenu({ className }: CategoryMenuProps = {}) {
    let categories: Category[] = [];
    try {
        const allCats = await getCachedCategories();
        categories = allCats
            .filter(cat => cat.showInMenu !== false)
            .slice(0, 50);
    } catch (error) {
        console.warn("Could not load categories for menu.", error);
    }
    
    return (
        <Card className={cn("rounded-xl border border-border/70 shadow-xs overflow-hidden flex flex-col h-full bg-card/95", className)}>
            <div className="p-2 border-b bg-primary/5 shrink-0">
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm sm:text-base shadow-xs">
                    <LayoutGrid className="h-4 w-4 shrink-0" />
                    <span>All Categories</span>
                </div>
            </div>
            <nav className="p-2 flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-muted-foreground/20 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40">
                <ul className="space-y-0.5">
                    {categories.map((cat, idx) => (
                        <li key={cat.id || cat.permalink || idx}>
                            <Link 
                                href={`/category/${cat.permalink || ''}`} 
                                className="flex items-center justify-between px-3 py-2 text-sm font-medium text-foreground/90 rounded-lg transition-all duration-150 hover:bg-primary/8 hover:text-primary hover:translate-x-0.5 group"
                            >
                                <span className="truncate">{cat.name}</span>
                                <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary shrink-0" />
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
        </Card>
    )
}
