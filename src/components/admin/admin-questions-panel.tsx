"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import type { Product, ProductQuestion } from "@/lib/placeholder-data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle2, Clock, HelpCircle, Loader2, MessageSquare, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { collection, getDocs, doc, updateDoc, deleteDoc, docToJSON, db } from "@/lib/db";

type QuestionFilter = "all" | "unanswered" | "answered";

interface AdminQuestionsPanelProps {
  products?: Product[];
}

export function AdminQuestionsPanel({ products: propProducts }: AdminQuestionsPanelProps) {
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>(propProducts || []);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<QuestionFilter>("all");
  const [questionToReply, setQuestionToReply] = useState<ProductQuestion | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSavingReply, setIsSavingReply] = useState(false);
  const [questionToDelete, setQuestionToDelete] = useState<ProductQuestion | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (propProducts && propProducts.length > 0) {
      setAllProducts(propProducts);
    }
  }, [propProducts]);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [questionsSnapshot, productsSnapshot] = await Promise.all([
          getDocs(collection(db, "product_questions")),
          propProducts && propProducts.length > 0
            ? Promise.resolve(null)
            : getDocs(collection(db, "products")),
        ]);

        const list = questionsSnapshot.docs.map((d) => docToJSON(d) as ProductQuestion);
        setQuestions(list);

        if (productsSnapshot) {
          setAllProducts(productsSnapshot.docs.map((d) => docToJSON(d) as Product));
        }
      } catch (error) {
        console.error("Failed to fetch product questions:", error);
        toast({
          variant: "destructive",
          title: "Error Fetching Questions",
          description: "Could not load customer questions.",
        });
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [toast, propProducts]);

  const filteredQuestions = useMemo(() => {
    return questions
      .filter((q) => {
        const isAnswered = Boolean(q.reply?.text?.trim()) || q.status === "answered";
        if (filter === "answered") return isAnswered;
        if (filter === "unanswered") return !isAnswered;
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [questions, filter]);

  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(q.reply?.text?.trim()) || q.status === "answered").length,
    [questions]
  );
  const unansweredCount = questions.length - answeredCount;

  const handleOpenReplyDialog = (q: ProductQuestion) => {
    setQuestionToReply(q);
    setReplyText(q.reply?.text || "");
  };

  const handleSaveReply = async () => {
    if (!questionToReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) {
      toast({
        variant: "destructive",
        title: "Reply Required",
        description: "Please enter your answer before saving.",
      });
      return;
    }

    setIsSavingReply(true);
    const questionRef = doc(db, "product_questions", questionToReply.id);
    const replyData = {
      text: trimmed,
      date: new Date().toISOString(),
      author: "Admin",
    };

    try {
      await updateDoc(questionRef, {
        reply: replyData,
        status: "answered",
      });
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === questionToReply.id
            ? { ...q, reply: replyData, status: "answered" }
            : q
        )
      );
      setQuestionToReply(null);
      setReplyText("");
      toast({
        title: "Answer Published",
        description: "Your reply is now visible publicly on the product page.",
      });
    } catch (error) {
      console.error("Error saving question reply:", error);
      toast({
        variant: "destructive",
        title: "Reply Failed",
        description: "Could not save your answer.",
      });
    } finally {
      setIsSavingReply(false);
    }
  };

  const handleDeleteQuestion = async () => {
    if (!questionToDelete) return;
    try {
      await deleteDoc(doc(db, "product_questions", questionToDelete.id));
      setQuestions((prev) => prev.filter((q) => q.id !== questionToDelete.id));
      setQuestionToDelete(null);
      toast({
        title: "Question Deleted",
        description: "The customer question has been permanently removed.",
      });
    } catch (error) {
      console.error("Error deleting question:", error);
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: "Could not delete the question.",
      });
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-primary" />
            Product Questions &amp; Answers
          </CardTitle>
          <CardDescription>
            View public pre-purchase customer questions and publish official answers.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as QuestionFilter)}>
            <TabsList className="mb-4">
              <TabsTrigger value="all">All ({questions.length})</TabsTrigger>
              <TabsTrigger value="unanswered">Unanswered ({unansweredCount})</TabsTrigger>
              <TabsTrigger value="answered">Answered ({answeredCount})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-4">
            {isLoading ? (
              <div className="flex justify-center items-center p-12">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            ) : filteredQuestions.length > 0 ? (
              filteredQuestions.map((q) => {
                const product = allProducts.find((p) => p.id === q.productId);
                const isAnswered = Boolean(q.reply?.text?.trim());
                return (
                  <Card key={q.id} className="p-4">
                    <div className="flex items-start gap-4">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={q.avatar} alt={q.author} />
                        <AvatarFallback>{q.author.charAt(0).toUpperCase()}</AvatarFallback>
                      </Avatar>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold">{q.author}</p>
                              {isAnswered ? (
                                <Badge className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 hover:bg-emerald-500/10">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Answered
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="gap-1 text-amber-600 border-amber-500/30 bg-amber-500/5">
                                  <Clock className="h-3 w-3" />
                                  Unanswered
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {new Date(q.date).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleOpenReplyDialog(q)}
                              className="gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 hover:opacity-95"
                            >
                              <MessageSquare className="h-4 w-4" />
                              {isAnswered ? "Edit Answer" : "Reply"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => setQuestionToDelete(q)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <p className="text-sm text-foreground mt-3 whitespace-pre-line">
                          <span className="font-semibold text-primary mr-1.5">Q:</span>
                          {q.question}
                        </p>

                        <div className="text-sm mt-3">
                          <span className="text-muted-foreground">Product: </span>
                          {product ? (
                            <Link
                              href={`/products/${product.permalink || product.id}#questions`}
                              className="font-medium text-primary hover:underline"
                              target="_blank"
                            >
                              {product.name}
                            </Link>
                          ) : (
                            <span className="font-medium text-destructive">
                              Product not found ({q.productId})
                            </span>
                          )}
                        </div>

                        {q.reply?.text && (
                          <div className="mt-4 ml-4 sm:ml-8 pl-4 border-l-2 border-primary bg-secondary/50 rounded-r-lg">
                            <div className="flex items-center gap-2 pt-3">
                              <p className="font-semibold text-sm">
                                Answer from {q.reply.author || "Admin"}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                on {new Date(q.reply.date).toLocaleDateString()}
                              </p>
                            </div>
                            <p className="text-muted-foreground pb-3 pt-1 whitespace-pre-line">
                              {q.reply.text}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                No questions found for this filter.
              </div>
            )}
          </div>
        </CardContent>

        <CardFooter>
          <div className="text-xs text-muted-foreground">
            Showing <strong>{filteredQuestions.length}</strong> of{" "}
            <strong>{questions.length}</strong> questions.
          </div>
        </CardFooter>
      </Card>

      <Dialog open={!!questionToReply} onOpenChange={(open) => !open && setQuestionToReply(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Answer Customer Question</DialogTitle>
            <DialogDescription>
              Replying to {questionToReply?.author}&apos;s question on &quot;
              {allProducts.find((p) => p.id === questionToReply?.productId)?.name || "Product"}
              &quot;.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <blockquote className="border-l-4 pl-4 italic text-sm text-muted-foreground bg-secondary/50 p-2 rounded-r-md">
              &quot;{questionToReply?.question}&quot;
            </blockquote>
            <div className="space-y-2">
              <Label htmlFor="question-reply-text">Your Answer</Label>
              <Textarea
                id="question-reply-text"
                rows={5}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a clear, helpful answer..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setQuestionToReply(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveReply}
              disabled={isSavingReply}
              className="bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 hover:opacity-95"
            >
              {isSavingReply ? "Saving..." : "Publish Answer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!questionToDelete} onOpenChange={(open) => !open && setQuestionToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Question?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the question from {questionToDelete?.author}. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteQuestion}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete Question
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
