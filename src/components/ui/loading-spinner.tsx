import React from "react";
import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-4 w-4 border-2",
  md: "h-7 w-7 border-[2.5px]",
  lg: "h-11 w-11 border-[3px]",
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
      className={cn("inline-flex flex-col items-center justify-center gap-2.5", className)}
    >
      <div className="relative flex items-center justify-center">
        <span
          className={cn(
            "rounded-full border-primary/20 border-t-primary border-r-blue-500 animate-spin block",
            SIZE_CLASSES[size]
          )}
        />
        {size === "lg" && (
          <span className="absolute h-5 w-5 rounded-full border-2 border-transparent border-b-primary/60 animate-spin [animation-direction:reverse] [animation-duration:0.8s]" />
        )}
      </div>
      {label ? (
        <span className="text-xs sm:text-sm font-medium text-muted-foreground tracking-tight animate-pulse">
          {label}
        </span>
      ) : (
        <span className="sr-only">Loading...</span>
      )}
    </div>
  );
}
