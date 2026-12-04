import React from "react";
import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const OUTER_SIZE = {
  sm: "h-4 w-4",
  md: "h-9 w-9",
  lg: "h-14 w-14",
};

const OUTER_BORDER = {
  sm: "border-2",
  md: "border-[3px]",
  lg: "border-[3.5px]",
};

export function LoadingSpinner({
  size = "md",
  label,
  className,
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex flex-col items-center justify-center gap-3", className)}
    >
      <div className={cn("relative flex items-center justify-center shrink-0", OUTER_SIZE[size])}>
        {/* Ambient brand glow */}
        {size !== "sm" && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#7E22CE]/30 via-[#ff00ff]/25 to-indigo-500/30 blur-[5px] animate-pulse"
          />
        )}

        {/* Primary rotating gradient ring */}
        <span
          aria-hidden="true"
          className={cn(
            "block h-full w-full rounded-full border-primary/15 border-t-[#7E22CE] border-r-[#ff00ff] dark:border-t-purple-400 dark:border-r-fuchsia-400 animate-spin",
            OUTER_BORDER[size]
          )}
        />

        {/* Counter-rotating inner orbital arc */}
        {size !== "sm" && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute rounded-full border-2 border-transparent border-b-indigo-500 border-l-primary/70 animate-spin [animation-direction:reverse] [animation-duration:0.85s]",
              size === "lg" ? "inset-2" : "inset-1.5"
            )}
          />
        )}

        {/* Center glowing core dot */}
        {size !== "sm" && (
          <span
            aria-hidden="true"
            className={cn(
              "rounded-full bg-gradient-to-br from-[#7E22CE] to-[#ff00ff] shadow-[0_0_8px_hsl(var(--primary)/0.75)] animate-pulse",
              size === "lg" ? "h-2.5 w-2.5" : "h-1.5 w-1.5"
            )}
          />
        )}
      </div>

      {label ? (
        <span className="text-xs sm:text-sm font-semibold text-muted-foreground tracking-tight animate-pulse">
          {label}
        </span>
      ) : (
        <span className="sr-only">Loading...</span>
      )}
    </div>
  );
}
