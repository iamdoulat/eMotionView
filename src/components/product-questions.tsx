"use client";

import type { ProductQuestion } from "@/lib/placeholder-data";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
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
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  LogIn,
  MessageCircleQuestion,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useProductPurchaseStatus } from "@/hooks/use-product-purchase-status";
import { getAuthHeaders } from "@/lib/client-auth";

interface ProductQuestionsProps {
  productId: string;
  questions: ProductQuestion[];
}

function formatQuestionDate(dateValue?: string): string {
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

export function ProductQuestions({
  productId,
  questions: initialQuestions,
}: ProductQuestionsProps) {
  const [questions, setQuestions] = useState<ProductQuestion[]>(initialQuestions);
  const [questionText, setQuestionText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setQuestions(initialQuestions);
  }, [initialQuestions]);

  const { toast } = useToast();
  const { user, isAuthLoading, hasPurchased, isCheckingPurchase } =
    useProductPurchaseStatus(productId);
  const pathname = usePathname() || "/";
  const signInHref = `/sign-in?redirect=${encodeURIComponent(`${pathname}#questions`)}`;
  const signUpHref = `/sign-up?redirect=${encodeURIComponent(`${pathname}#questions`)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast({
        variant: "destructive",
        title: "Login Required",
        description: "Please sign in to ask a question about this product.",
      });
      return;
    }

    if (hasPurchased) {
      toast({
        variant: "destructive",
        title: "Questions Closed for Buyers",
        description:
          "You have already purchased this product. Please share your feedback in Customer Reviews.",
      });
      return;
    }

    const trimmed = questionText.trim();
    if (!trimmed) {
      toast({
        variant: "destructive",
        title: "Question Required",
        description: "Please enter your question before submitting.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const authorName =
        user.displayName?.trim() ||
        user.email?.split("@")[0] ||
        "Customer";
      const nowIso = new Date().toISOString();

      const payload = {
        productId,
        userId: user.uid,
        author: authorName,
        avatar: user.photoURL || "",
        question: trimmed,
        date: nowIso,
        status: "unanswered" as const,
      };

      const headers = await getAuthHeaders();
      const res = await fetch("/api/data/product_questions", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not submit your question.");
      }

      const created: ProductQuestion = {
        id: data?.id || `q-${Date.now()}`,
        ...payload,
      };

      setQuestions((prev) => [created, ...prev]);
      setQuestionText("");
      toast({
        title: "Question Submitted",
        description:
          "Your question is now visible publicly. Our team will answer it shortly.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Submission Failed",
        description: error?.message || "Could not submit your question.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left Column: Ask a Question Card */}
      <div className="lg:col-span-4 space-y-5">
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/60 bg-muted/20">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <MessageCircleQuestion className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-base font-bold">Ask a Question</CardTitle>
                <CardDescription className="text-xs">
                  Pre-purchase inquiries answered by our team
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          {isAuthLoading || isCheckingPurchase ? (
            <CardContent className="p-5 space-y-3">
              <Skeleton className="h-5 w-36" />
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
                  Sign in required to ask a question
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                  Logged-in shoppers who have not purchased this product yet can ask pre-purchase questions here.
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
                    Sign In to Ask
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
          ) : hasPurchased ? (
            <CardContent className="p-6 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  Questions closed for verified buyers
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                  You have already purchased this product, so pre-purchase questions are closed for your account. You can leave a product review instead.
                </p>
              </div>
              <Button
                asChild
                size="sm"
                className="rounded-xl gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
              >
                <a href="#reviews">
                  <Sparkles className="h-4 w-4" />
                  Go to Customer Reviews
                </a>
              </Button>
            </CardContent>
          ) : (
            <form onSubmit={handleSubmit}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 border border-border/60 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="h-7 w-7 border border-border shrink-0">
                      <AvatarImage src={user.photoURL || ""} alt={user.displayName || "User"} />
                      <AvatarFallback className="text-[11px] font-bold bg-primary/10 text-primary">
                        {getInitials(user.displayName || user.email || "C")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {user.displayName || user.email?.split("@")[0] || "Customer"}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        Asking publicly
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0 border-primary/30 text-primary bg-primary/5">
                    Logged In
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-question-input" className="text-xs font-semibold">
                    Your Question
                  </Label>
                  <Textarea
                    id="product-question-input"
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    rows={4}
                    placeholder="Ask about compatibility, warranty, battery life, or delivery..."
                    className="rounded-xl resize-none text-sm"
                    maxLength={2000}
                  />
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Questions &amp; replies are public.</span>
                    <span className="tabular-nums">{questionText.length}/2000</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
                >
                  {isSubmitting ? "Submitting..." : "Submit Question"}
                </Button>
              </CardContent>
            </form>
          )}
        </Card>
      </div>

      {/* Right Column: Public Questions & Answers List */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base sm:text-lg font-bold tracking-tight">
            Community Questions ({questions.length})
          </h3>
        </div>

        {questions.length > 0 ? (
          <div className="space-y-4">
            {questions.map((q) => (
              <Card
                key={q.id}
                className="rounded-2xl border-border/80 shadow-xs overflow-hidden"
              >
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar className="h-9 w-9 border border-border/80 shrink-0">
                        <AvatarImage src={q.avatar || ""} alt={q.author} />
                        <AvatarFallback className="text-xs font-bold bg-primary/10 text-primary">
                          {getInitials(q.author)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-foreground truncate">
                            {q.author}
                          </p>
                          <span className="text-[11px] text-muted-foreground">
                            {formatQuestionDate(q.date)}
                          </span>
                        </div>
                        <p className="text-sm text-foreground/95 leading-relaxed whitespace-pre-line">
                          <span className="font-bold text-primary mr-1.5">Q:</span>
                          {q.question}
                        </p>
                      </div>
                    </div>

                    {q.reply?.text ? (
                      <Badge className="shrink-0 gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 hover:bg-emerald-500/10">
                        <CheckCircle2 className="h-3 w-3" />
                        Answered
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0 gap-1 text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/5">
                        <Clock className="h-3 w-3" />
                        Awaiting Answer
                      </Badge>
                    )}
                  </div>

                  {q.reply?.text && (
                    <div className="ml-2 sm:ml-6 pl-4 py-3 pr-4 border-l-2 border-primary bg-muted/40 rounded-r-xl space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-primary">
                          Answer from {q.reply.author || "Store Support"}
                        </span>
                        {q.reply.date && (
                          <span className="text-[11px] text-muted-foreground">
                            on {formatQuestionDate(q.reply.date)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-line">
                        {q.reply.text}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="rounded-2xl border-border/80 shadow-xs">
            <CardContent className="p-10 text-center space-y-2.5">
              <div className="mx-auto h-11 w-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <HelpCircle className="h-5 w-5" />
              </div>
              <p className="text-base font-bold text-foreground">No questions yet</p>
              <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
                Have a question about this product before buying? Sign in and ask — our team&apos;s answer will appear publicly here.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
