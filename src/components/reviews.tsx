"use client";

import type { Review } from "@/lib/placeholder-data";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  HelpCircle,
  Lock,
  LogIn,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  UserPlus,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useProductPurchaseStatus } from "@/hooks/use-product-purchase-status";
import { getAuthHeaders } from "@/lib/client-auth";
import { cn } from "@/lib/utils";

interface ReviewsProps {
  productId: string;
  reviews: Review[];
  averageRating: number;
}

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

function formatReviewDate(dateValue?: string): string {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return String(dateValue);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function getInitials(name?: string): string {
  const parts = String(name || "C").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Reviews({
  reviews: approvedReviews,
  productId,
  averageRating,
}: ReviewsProps) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { toast } = useToast();
  const { user, isAuthLoading, hasPurchased, isCheckingPurchase } =
    useProductPurchaseStatus(productId);
  const pathname = usePathname() || "/";
  const signInHref = `/sign-in?redirect=${encodeURIComponent(`${pathname}#reviews`)}`;
  const signUpHref = `/sign-up?redirect=${encodeURIComponent(`${pathname}#reviews`)}`;

  const ratingBreakdown = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of approvedReviews) {
      const clamped = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0)));
      counts[clamped] = (counts[clamped] || 0) + 1;
    }
    const total = approvedReviews.length;
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: counts[star] || 0,
      percent: total > 0 ? Math.round(((counts[star] || 0) / total) * 100) : 0,
    }));
  }, [approvedReviews]);

  const computedAverage = useMemo(() => {
    if (approvedReviews.length === 0) return 0;
    if (averageRating > 0) return averageRating;
    const sum = approvedReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return sum / approvedReviews.length;
  }, [approvedReviews, averageRating]);

  const activeStar = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast({
        variant: "destructive",
        title: "Login Required",
        description: "Please sign in to submit a product review.",
      });
      return;
    }

    const trimmedComment = comment.trim();
    if (rating === 0 || !trimmedComment) {
      toast({
        variant: "destructive",
        title: "Missing Information",
        description: "Please select a star rating and write your comment.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const authorName =
        user.displayName?.trim() ||
        user.email?.split("@")[0] ||
        "Customer";

      const newReview = {
        productId,
        userId: user.uid,
        author: authorName,
        avatar: user.photoURL || "",
        rating,
        comment: trimmedComment,
        date: new Date().toISOString(),
        status: "pending",
      };

      const headers = await getAuthHeaders();
      const res = await fetch("/api/data/reviews", {
        method: "POST",
        headers,
        body: JSON.stringify(newReview),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || "Could not submit review.");
      }

      setRating(0);
      setComment("");
      toast({
        title: "Review Submitted",
        description: "Thank you! Your review is pending admin approval.",
      });
    } catch (error: any) {
      console.error("Error submitting review:", error);
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: error?.message || "Could not submit your review. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Rating Summary + Write a Review / Login Gate */}
      <div className="lg:col-span-5 space-y-5">
        {/* Rating Overview Card */}
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
          <CardContent className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-black tracking-tight tabular-nums text-foreground">
                    {computedAverage.toFixed(1)}
                  </span>
                  <span className="text-sm font-medium text-muted-foreground">/ 5.0</span>
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={cn(
                        "h-4 w-4",
                        i < Math.round(computedAverage)
                          ? "text-amber-400"
                          : "text-muted-foreground/25"
                      )}
                      fill={i < Math.round(computedAverage) ? "currentColor" : "transparent"}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Based on{" "}
                  <strong className="text-foreground">{approvedReviews.length}</strong>{" "}
                  verified {approvedReviews.length === 1 ? "review" : "reviews"}
                </p>
              </div>

              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25 shrink-0">
                <Star className="h-6 w-6 fill-current" />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-border/60">
              {ratingBreakdown.map((row) => (
                <div key={row.star} className="flex items-center gap-2.5 text-xs">
                  <span className="w-8 font-semibold text-muted-foreground flex items-center gap-0.5 tabular-nums">
                    {row.star}
                    <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                  <span className="w-7 text-right text-muted-foreground tabular-nums">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Write a Review Card OR Login Gate */}
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-base font-bold">Write a Review</CardTitle>
                  <CardDescription className="text-xs">
                    Share your experience with this product
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>

          {isAuthLoading || isCheckingPurchase ? (
            <CardContent className="p-5 space-y-3">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-9 w-36 rounded-xl" />
            </CardContent>
          ) : !user ? (
            <CardContent className="p-6 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  Sign in required to give a review
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                  Only logged-in customers can rate and share product comments.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <Button
                  asChild
                  size="sm"
                  className="w-full sm:w-auto rounded-xl gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
                >
                  <Link href={signInHref}>
                    <LogIn className="h-4 w-4" />
                    Sign In to Review
                  </Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="w-full sm:w-auto rounded-xl gap-1.5"
                >
                  <Link href={signUpHref}>
                    <UserPlus className="h-4 w-4" />
                    Create Account
                  </Link>
                </Button>
              </div>
            </CardContent>
          ) : !hasPurchased ? (
            <CardContent className="p-6 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  Purchase required to write a review
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                  You haven&apos;t purchased this product yet. Have a question before buying? Ask in Questions &amp; Answers above — reviews unlock after your purchase.
                </p>
              </div>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="rounded-xl gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
              >
                <a href="#questions">
                  <HelpCircle className="h-4 w-4" />
                  Ask a Question Instead
                </a>
              </Button>
            </CardContent>
          ) : (
            <form onSubmit={handleSubmit}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 border border-border/60 px-3 py-2">
                  <span className="text-xs text-muted-foreground truncate">
                    Posting as{" "}
                    <strong className="text-foreground">
                      {user.displayName || user.email?.split("@")[0] || "Customer"}
                    </strong>
                  </span>
                  <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-600 bg-emerald-500/10 shrink-0">
                    Signed In
                  </Badge>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Your Rating</Label>
                    {activeStar > 0 && (
                      <Badge variant="secondary" className="text-[11px] font-semibold">
                        {activeStar}/5 · {RATING_LABELS[activeStar]}
                      </Badge>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-1.5"
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {[...Array(5)].map((_, i) => {
                      const starValue = i + 1;
                      const filled = starValue <= activeStar;
                      return (
                        <button
                          key={i}
                          type="button"
                          aria-label={`Rate ${starValue} star${starValue > 1 ? "s" : ""}`}
                          onMouseEnter={() => setHoverRating(starValue)}
                          onClick={() => setRating(starValue)}
                          className="p-0.5 rounded-md transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Star
                            className={cn(
                              "h-7 w-7 transition-colors",
                              filled ? "text-amber-400" : "text-muted-foreground/30"
                            )}
                            fill={filled ? "currentColor" : "transparent"}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="review-comment" className="text-xs font-semibold">
                    Your Comments
                  </Label>
                  <Textarea
                    id="review-comment"
                    placeholder="Write your honest thoughts about quality, battery, delivery, or performance..."
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="rounded-xl resize-none text-sm"
                    required
                  />
                </div>
              </CardContent>
              <CardFooter className="px-5 pb-5 pt-0">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl font-semibold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
                >
                  {isSubmitting ? "Submitting Review..." : "Submit Review"}
                </Button>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>

      {/* Right Column: Verified Customer Reviews List */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-foreground">
            Customer Reviews ({approvedReviews.length})
          </h3>
          {approvedReviews.length > 0 && (
            <Badge variant="outline" className="rounded-full text-xs font-semibold">
              {computedAverage.toFixed(1)} ★ Average
            </Badge>
          )}
        </div>

        {approvedReviews.length === 0 ? (
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardContent className="py-12 px-6 text-center space-y-2.5">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <MessageSquare className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-foreground">No reviews yet</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Be the first customer to share your experience with this product.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {approvedReviews.map((review) => {
              const safeAvatar =
                review.avatar && !review.avatar.includes("placehold.co")
                  ? review.avatar
                  : "";
              return (
                <Card
                  key={review.id}
                  className="rounded-2xl border-border/80 shadow-xs hover:shadow-sm transition-shadow overflow-hidden"
                >
                  <CardContent className="p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="h-10 w-10 border border-border shrink-0">
                          {safeAvatar ? (
                            <AvatarImage src={safeAvatar} alt={review.author} />
                          ) : null}
                          <AvatarFallback className="bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white text-xs font-bold">
                            {getInitials(review.author)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground truncate">
                            {review.author}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatReviewDate(review.date)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 shrink-0">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={cn(
                              "h-3.5 w-3.5",
                              i < review.rating
                                ? "text-amber-400"
                                : "text-muted-foreground/25"
                            )}
                            fill={i < review.rating ? "currentColor" : "transparent"}
                          />
                        ))}
                        <span className="ml-1 text-xs font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {Number(review.rating || 0).toFixed(1)}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                      {review.comment}
                    </p>

                    {review.reply && (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Reply from {review.reply.author}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {formatReviewDate(review.reply.date)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-foreground/85 leading-relaxed">
                          {review.reply.text}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
