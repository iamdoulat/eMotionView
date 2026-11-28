import Image from "next/image";
import type { FeatureItem } from "@/lib/placeholder-data";
import { defaultFeaturesBar } from "@/lib/placeholder-data";

export function HomeFeaturesBar({ items = defaultFeaturesBar }: { items?: FeatureItem[] }) {
  const displayItems = items && Array.isArray(items) && items.length > 0 ? items : defaultFeaturesBar;

  return (
    <section className="bg-background border-t border-border/60">
      <div className="container mx-auto px-3 sm:px-4 py-3 md:py-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {displayItems.map((item, index) => (
            <div
              key={item.id || index}
              className="group flex items-center justify-center gap-3 sm:gap-3.5 rounded-xl border border-border/70 bg-card/60 backdrop-blur-xs px-3 py-3 sm:px-4 sm:py-3.5 transition-all duration-300 hover:border-primary/40 hover:bg-card hover:shadow-md cursor-default text-left"
            >
              <div className="relative h-11 w-11 sm:h-12 sm:w-12 shrink-0 flex items-center justify-center rounded-xl bg-primary/5 dark:bg-primary/10 border border-primary/10 transition-all duration-300 group-hover:bg-primary/15 group-hover:border-primary/25 group-hover:scale-110 group-hover:shadow-xs">
                <Image
                  src={item.image || "/images/features/24-7-support.gif"}
                  alt={item.title || "Feature Icon"}
                  width={48}
                  height={48}
                  unoptimized
                  className="h-9 w-9 sm:h-10 sm:w-10 object-contain transition-transform duration-300"
                />
              </div>
              <div className="min-w-0 flex flex-col justify-center">
                <h3 className="font-semibold text-xs sm:text-sm text-foreground leading-tight group-hover:text-primary transition-colors">
                  {item.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-muted-foreground leading-tight mt-0.5">
                  {item.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
