"use client";

import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CheckoutAuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CheckoutAuthModal({ open, onOpenChange }: CheckoutAuthModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-2xl [&>button]:hidden">
        {/* Red circular close button at top-right */}
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Close modal"
          className="absolute right-3.5 top-3.5 h-7 w-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
        >
          <X className="h-4 w-4 stroke-[2.5]" />
        </button>

        <DialogHeader className="text-left space-y-1.5 pr-6">
          <DialogTitle className="font-headline text-xl sm:text-2xl font-bold text-foreground">
            Ready to check out?
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Sign in to track your order, or continue to checkout.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          <Link
            href="/sign-in?redirect=/checkout"
            onClick={() => onOpenChange(false)}
            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3.5 hover:border-primary/60 hover:bg-primary/5 transition-all group"
          >
            <div>
              <p className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                Log in
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Faster checkout next time
              </p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
          </Link>

          <Link
            href="/checkout"
            onClick={() => onOpenChange(false)}
            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3.5 hover:border-primary/60 hover:bg-primary/5 transition-all group"
          >
            <div>
              <p className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                Continue to Checkout
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Review your order &amp; sign in at checkout
              </p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
