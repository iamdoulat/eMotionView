"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/db";
import {
  AI_WORKFLOW_PRESETS,
  AUTOMATION_PALETTE_BLOCKS,
  COUNTRY_DIAL_ENTRIES,
  type AutomationFlowNode,
  type AutomationJobLog,
  type AutomationNodeType,
  type AutomationTriggerType,
  type AutomationWorkflow,
  type DelayUnit,
  type DiscountOfferPercent,
  formatDelayLabel,
  getDefaultAutomationWorkflows,
  makeNodeId,
  normalizeAndVerifyMobileNumber,
} from "@/lib/automation-workflows";
import {
  EMAIL_ITEMS_PLACEHOLDER,
  getSampleEmailItems,
  getSampleTemplateVariables,
  parseEmailButtonsAndText,
  renderTemplate,
} from "@/lib/notification-templates";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GripVertical,
  Heart,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  Workflow,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NotificationAiFlowBuilderProps {
  generalSettings?: {
    storeName?: string;
    phone?: string;
    email?: string;
    canonicalUrl?: string;
  };
  onWorkflowDispatched?: () => void;
}

const NODE_STYLE_META: Record<
  AutomationNodeType,
  {
    icon: React.ComponentType<{ className?: string }>;
    badge: string;
    ring: string;
    iconBg: string;
  }
> = {
  trigger: {
    icon: Zap,
    badge: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    ring: "border-indigo-500/40",
    iconBg: "bg-indigo-600 text-white",
  },
  verify_number: {
    icon: ShieldCheck,
    badge: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
    ring: "border-teal-500/40",
    iconBg: "bg-teal-600 text-white",
  },
  delay: {
    icon: Clock,
    badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    ring: "border-amber-500/40",
    iconBg: "bg-amber-500 text-white",
  },
  discount: {
    icon: Tag,
    badge: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    ring: "border-rose-500/40",
    iconBg: "bg-rose-600 text-white",
  },
  email: {
    icon: Mail,
    badge: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
    ring: "border-purple-500/40",
    iconBg: "bg-purple-600 text-white",
  },
  whatsapp: {
    icon: MessageSquare,
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    ring: "border-emerald-500/40",
    iconBg: "bg-emerald-600 text-white",
  },
  sms: {
    icon: Smartphone,
    badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
    ring: "border-sky-500/40",
    iconBg: "bg-sky-600 text-white",
  },
};

const QUICK_VARIABLES = [
  "{customerName}",
  "{itemsList}",
  "{cartTotal}",
  "{cartItemsCount}",
  "{checkoutUrl}",
  "{cartUrl}",
  "{wishlistUrl}",
  "{discountCode}",
  "{discountPercent}",
  "{discountCode5}",
  "{discountCode10}",
  "{storeName}",
];

function formatCumulativeOffset(minutes: number): string {
  if (minutes <= 0) return "Immediate (0m)";
  if (minutes < 60) return `+${minutes} min`;
  const hrs = minutes / 60;
  if (hrs < 24) return `+${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)} hr`;
  const days = hrs / 24;
  return `+${Number.isInteger(days) ? days : days.toFixed(1)} day`;
}

export function NotificationAiFlowBuilder({
  generalSettings,
  onWorkflowDispatched,
}: NotificationAiFlowBuilderProps) {
  const { toast } = useToast();

  const [workflows, setWorkflows] = useState<AutomationWorkflow[]>([]);
  const [jobs, setJobs] = useState<AutomationJobLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isProcessingJobs, setIsProcessingJobs] = useState(false);
  const [isClearingJobs, setIsClearingJobs] = useState(false);
  const [isTestingNode, setIsTestingNode] = useState(false);
  const [jobsPage, setJobsPage] = useState(1);
  const [jobsPerPage, setJobsPerPage] = useState(10);

  const [activeWorkflow, setActiveWorkflow] = useState<AutomationWorkflow>(() =>
    getDefaultAutomationWorkflows()[0]
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>("trigger-root");

  const [aiPrompt, setAiPrompt] = useState(AI_WORKFLOW_PRESETS[0].prompt);
  const [aiSourceBadge, setAiSourceBadge] = useState<string | null>(null);

  // Drag-and-drop state
  const [dragPayload, setDragPayload] = useState<
    | { kind: "palette"; blockType: Exclude<AutomationNodeType, "trigger"> }
    | { kind: "existing"; nodeId: string }
    | null
  >(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  // Test recipient fields for single-step test send
  const [testEmail, setTestEmail] = useState(generalSettings?.email || "");
  const [testPhone, setTestPhone] = useState(generalSettings?.phone || "");
  const [sampleVerifyInput, setSampleVerifyInput] = useState("+880 01851046320");
  const [sampleVerifyCountry, setSampleVerifyCountry] = useState("Bangladesh");

  const sampleVars = useMemo(
    () => getSampleTemplateVariables(generalSettings),
    [generalSettings]
  );
  const sampleEmailItems = useMemo(() => getSampleEmailItems(), []);

  const loadWorkflows = useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/notifications/workflows", {
        headers,
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load automation workflows");
      const data = await res.json();
      const list: AutomationWorkflow[] = Array.isArray(data.workflows) ? data.workflows : [];
      setWorkflows(list);
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      if (list.length > 0) {
        setActiveWorkflow(list[0]);
        setSelectedNodeId(list[0].nodes[0]?.id || "trigger-root");
        if (list[0].aiPrompt) setAiPrompt(list[0].aiPrompt);
      }
    } catch (err: any) {
      console.error("Failed to fetch AI automation workflows:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  const selectedNode = useMemo(
    () =>
      activeWorkflow.nodes.find((n) => n.id === selectedNodeId) ||
      activeWorkflow.nodes[0] ||
      null,
    [activeWorkflow.nodes, selectedNodeId]
  );

  // Compute cumulative timeline minutes for every node in visual canvas
  const cumulativeMinutesMap = useMemo(() => {
    const map = new Map<string, number>();
    let totalMins = 0;
    for (const node of activeWorkflow.nodes) {
      if (node.type === "delay" && node.enabled !== false) {
        const amt = Math.max(0, Number(node.delayAmount) || 0);
        const unit = node.delayUnit || "hours";
        totalMins += unit === "minutes" ? amt : unit === "days" ? amt * 24 * 60 : amt * 60;
      }
      map.set(node.id, totalMins);
    }
    return map;
  }, [activeWorkflow.nodes]);

  const handleGenerateAiWorkflow = async (regenerate = false) => {
    if (!aiPrompt.trim()) {
      toast({
        variant: "destructive",
        title: "Instruction Required",
        description: "Describe your Abandoned Cart or Wishlist automation flow in plain text first.",
      });
      return;
    }

    setIsGeneratingAi(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/notifications/workflows/ai-generate", {
        method: "POST",
        headers,
        body: JSON.stringify({ prompt: aiPrompt.trim(), regenerate }),
      });
      const data = await res.json();
      if (!res.ok || !data?.workflow) {
        throw new Error(data?.error || "AI failed to generate workflow");
      }

      setActiveWorkflow(data.workflow);
      setSelectedNodeId(data.workflow.nodes?.[1]?.id || data.workflow.nodes?.[0]?.id || "trigger-root");
      setAiSourceBadge(
        data.source === "ai"
          ? `AI Draft (${data.provider})`
          : "Smart Flow Draft"
      );

      toast({
        title: regenerate ? "Workflow Regenerated" : "AI Draft Workflow Ready",
        description: "Drag, customize steps, or click Save Workflow to activate.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Generation Error",
        description: err?.message || "Could not generate workflow.",
      });
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSaveWorkflow = async () => {
    setIsSaving(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/notifications/workflows", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...activeWorkflow,
          aiPrompt: aiPrompt.trim() || activeWorkflow.aiPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");

      const updatedList: AutomationWorkflow[] = Array.isArray(data.workflows)
        ? data.workflows
        : [];
      setWorkflows(updatedList);
      setJobs(Array.isArray(data.jobs) ? data.jobs : jobs);
      if (data.saved) setActiveWorkflow(data.saved);
      setAiSourceBadge(null);

      toast({
        title: "Workflow Saved to Database",
        description: `"${data.saved?.name || activeWorkflow.name}" is saved${
          data.saved?.enabled ? " and active for live triggers." : " (currently paused)."
        }`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: err?.message || "Could not persist workflow.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleSavedWorkflow = async (wf: AutomationWorkflow) => {
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/notifications/workflows", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: wf.id, enabled: !wf.enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Toggle failed");
      setWorkflows(Array.isArray(data.workflows) ? data.workflows : []);
      if (activeWorkflow.id === wf.id) {
        setActiveWorkflow((prev) => ({ ...prev, enabled: !wf.enabled }));
      }
      toast({
        title: !wf.enabled ? "Workflow Activated" : "Workflow Paused",
        description: wf.name,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Action Failed",
        description: err?.message || "Could not toggle workflow.",
      });
    }
  };

  const handleDeleteSavedWorkflow = async (wf: AutomationWorkflow) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/notifications/workflows?id=${encodeURIComponent(wf.id)}`,
        { method: "DELETE", headers }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      const list: AutomationWorkflow[] = Array.isArray(data.workflows) ? data.workflows : [];
      setWorkflows(list);
      setJobs(Array.isArray(data.jobs) ? data.jobs : jobs);
      if (activeWorkflow.id === wf.id && list.length > 0) {
        setActiveWorkflow(list[0]);
        setSelectedNodeId(list[0].nodes[0]?.id || "trigger-root");
      }
      toast({ title: "Workflow Deleted", description: wf.name });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: err?.message || "Could not delete workflow.",
      });
    }
  };

  const totalJobsPages = Math.max(1, Math.ceil(jobs.length / jobsPerPage));

  useEffect(() => {
    if (jobsPage > totalJobsPages) {
      setJobsPage(totalJobsPages);
    }
  }, [jobsPage, totalJobsPages]);

  const paginatedJobs = useMemo(() => {
    const start = (jobsPage - 1) * jobsPerPage;
    return jobs.slice(start, start + jobsPerPage);
  }, [jobs, jobsPage, jobsPerPage]);

  const handleClearJobs = async () => {
    if (jobs.length === 0) return;
    if (
      !confirm(
        "Are you sure you want to clean all scheduled & dispatched automation job logs?"
      )
    ) {
      return;
    }
    setIsClearingJobs(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/notifications/workflows?target=jobs", {
        method: "DELETE",
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to clean job logs");
      setJobs([]);
      setJobsPage(1);
      toast({
        title: "Automation Logs Cleaned",
        description: `Removed ${Number(data?.deletedCount || jobs.length)} job log entry(ies).`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Clean Failed",
        description: err?.message || "Could not clean automation job logs.",
      });
    } finally {
      setIsClearingJobs(false);
    }
  };

  const handleProcessDueJobsNow = async () => {
    setIsProcessingJobs(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/notifications/workflows/process", {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Processing failed");
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      const s = data.summary || { processed: 0, sent: 0, cancelled: 0, failed: 0 };
      toast({
        title: "Automation Queue Processed",
        description: `Processed ${s.processed} due job(s): ${s.sent} sent, ${s.cancelled} cancelled, ${s.failed} failed.`,
      });
      onWorkflowDispatched?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Queue Execution Failed",
        description: err?.message || "Failed to process due automation jobs.",
      });
    } finally {
      setIsProcessingJobs(false);
    }
  };

  const handleTestSelectedNode = async () => {
    if (!selectedNode || !["email", "whatsapp", "sms"].includes(selectedNode.type)) return;
    setIsTestingNode(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/notifications/workflows/process", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode: "test_node",
          trigger: activeWorkflow.trigger,
          workflowId: activeWorkflow.id,
          workflowName: activeWorkflow.name,
          node: selectedNode,
          testEmail: testEmail.trim(),
          testPhone: testPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Test failed");
      if (Array.isArray(data.jobs)) setJobs(data.jobs);
      onWorkflowDispatched?.();

      if (data.success) {
        toast({
          title: `Test ${selectedNode.type.toUpperCase()} Sent!`,
          description: data.generatedCouponCode
            ? `Dispatched with auto-generated ${data.discountPercent}% coupon: ${data.generatedCouponCode}`
            : `Message dispatched successfully via ${selectedNode.type}.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Test Dispatch Failed",
          description: data.message || "Check recipient email/phone or gateway credentials.",
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Test Failed",
        description: err?.message || "Could not dispatch test message.",
      });
    } finally {
      setIsTestingNode(false);
    }
  };

  // Canvas Manipulation Helpers
  const insertNodeAt = (
    blockType: Exclude<AutomationNodeType, "trigger">,
    targetIndex: number
  ) => {
    const def = AUTOMATION_PALETTE_BLOCKS.find((b) => b.type === blockType);
    if (!def) return;
    const newNode: AutomationFlowNode = {
      ...def.defaultNode,
      id: makeNodeId(blockType),
      ...(blockType === "email" && activeWorkflow.trigger === "wishlist_added"
        ? {
            ctaLabel: "Shop My Wishlist Now",
            ctaUrl: "{wishlistUrl}",
          }
        : {}),
    };
    const nextNodes = [...activeWorkflow.nodes];
    const safeIdx = Math.max(1, Math.min(nextNodes.length, targetIndex));
    nextNodes.splice(safeIdx, 0, newNode);
    setActiveWorkflow((prev) => ({ ...prev, nodes: nextNodes }));
    setSelectedNodeId(newNode.id);
  };

  const moveNodeToIndex = (nodeId: string, targetIndex: number) => {
    const currentIndex = activeWorkflow.nodes.findIndex((n) => n.id === nodeId);
    if (currentIndex <= 0) return; // Keep trigger pinned at index 0
    const nextNodes = [...activeWorkflow.nodes];
    const [moved] = nextNodes.splice(currentIndex, 1);
    const adjustedTarget = currentIndex < targetIndex ? targetIndex - 1 : targetIndex;
    const safeIdx = Math.max(1, Math.min(nextNodes.length, adjustedTarget));
    nextNodes.splice(safeIdx, 0, moved);
    setActiveWorkflow((prev) => ({ ...prev, nodes: nextNodes }));
  };

  const shiftNode = (nodeId: string, delta: -1 | 1) => {
    const idx = activeWorkflow.nodes.findIndex((n) => n.id === nodeId);
    if (idx <= 0) return;
    const target = idx + delta;
    if (target < 1 || target >= activeWorkflow.nodes.length) return;
    const nextNodes = [...activeWorkflow.nodes];
    const tmp = nextNodes[idx];
    nextNodes[idx] = nextNodes[target];
    nextNodes[target] = tmp;
    setActiveWorkflow((prev) => ({ ...prev, nodes: nextNodes }));
  };

  const removeNode = (nodeId: string) => {
    if (nodeId === "trigger-root") return;
    const nextNodes = activeWorkflow.nodes.filter((n) => n.id !== nodeId);
    setActiveWorkflow((prev) => ({ ...prev, nodes: nextNodes }));
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(nextNodes[0]?.id || "trigger-root");
    }
  };

  const updateSelectedNode = (patch: Partial<AutomationFlowNode>) => {
    if (!selectedNode) return;
    setActiveWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
    }));
  };

  const updateTriggerType = (nextTrigger: AutomationTriggerType) => {
    setActiveWorkflow((prev) => ({
      ...prev,
      trigger: nextTrigger,
      nodes: prev.nodes.map((n) =>
        n.type === "trigger"
          ? {
              ...n,
              title:
                nextTrigger === "wishlist_added"
                  ? "Wishlist Item Added"
                  : "Abandoned Cart Trigger",
            }
          : n
      ),
    }));
  };

  const handleDropAt = (insertIdx: number) => {
    if (!dragPayload) return;
    if (dragPayload.kind === "palette") {
      insertNodeAt(dragPayload.blockType, insertIdx);
    } else if (dragPayload.kind === "existing") {
      moveNodeToIndex(dragPayload.nodeId, insertIdx);
    }
    setDragPayload(null);
    setDropTargetIndex(null);
  };

  const createNewBlankWorkflow = () => {
    const nowIso = new Date().toISOString();
    const blank: AutomationWorkflow = {
      id: makeNodeId("wf"),
      name: "New Cart & Wishlist Automation",
      description: "Custom multi-channel notification flow.",
      trigger: "abandoned_cart",
      enabled: true,
      isAiDraft: true,
      nodes: [
        {
          id: "trigger-root",
          type: "trigger",
          title: "Abandoned Cart Trigger",
          enabled: true,
        },
        {
          id: makeNodeId("delay"),
          type: "delay",
          title: "Wait 1 Hour",
          delayAmount: 1,
          delayUnit: "hours",
          enabled: true,
        },
        {
          id: makeNodeId("email"),
          type: "email",
          title: "Send Recovery Email (5% OFF)",
          discountOffer: "5",
          subject: "You left items in your cart - {discountPercent} OFF inside!",
          messageBody:
            "Hello {customerName},\n\nComplete your order ({cartTotal}) with *{discountCode5}* for 5% OFF:\n{itemsList}\n\n[button:Complete Checkout Now|{checkoutUrl}]",
          ctaLabel: "Complete Checkout Now",
          ctaUrl: "{checkoutUrl}",
          enabled: true,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setActiveWorkflow(blank);
    setSelectedNodeId("trigger-root");
    setAiSourceBadge("New Draft");
  };

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-muted/35 pb-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex items-center justify-center w-11 h-11 rounded-full bg-primary text-primary-foreground shadow-sm shrink-0">
              <Workflow className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="font-headline text-xl font-bold text-foreground">
                  AI Automation Flow Builder (Abandoned Carts &amp; Wishlist)
                </CardTitle>
                {aiSourceBadge && (
                  <Badge className="bg-purple-600 text-white text-[10px] font-bold">
                    {aiSourceBadge}
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs sm:text-sm mt-0.5">
                Drag triggers, delays, auto-generated 5%/10% coupons, and Email / WhatsApp / SMS gateways onto the flow canvas, or let AI generate and regenerate drafts from plain text.
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={createNewBlankWorkflow}
              className="h-9 rounded-xl text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              New Flow
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessingJobs}
              onClick={handleProcessDueJobsNow}
              className="h-9 rounded-xl text-xs gap-1.5"
            >
              <Play className={cn("h-3.5 w-3.5", isProcessingJobs && "animate-pulse")} />
              {isProcessingJobs ? "Processing..." : "Run Due Jobs"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={handleSaveWorkflow}
              className="h-9 rounded-xl text-xs gap-1.5 font-bold bg-primary text-primary-foreground"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isSaving ? "Saving..." : "Save Workflow"}
            </Button>
          </div>
        </div>

        {/* Plain-Text AI Generator Prompt Box */}
        <div className="mt-5 rounded-2xl border border-primary/25 bg-background/90 p-4 space-y-3 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <Label className="text-xs font-bold flex items-center gap-1.5 text-primary">
              <Wand2 className="h-4 w-4" />
              Plain-Text AI Workflow Generator
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {AI_WORKFLOW_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setAiPrompt(preset.prompt)}
                  className="text-[11px] px-2.5 py-1 rounded-lg border border-border bg-muted/50 hover:border-primary/50 hover:text-primary transition-colors text-left"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-2.5">
            <Textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              rows={2}
              placeholder="Describe your workflow in plain text, e.g.: When user leaves items in cart, immediately send SMS reminder, wait 1 hour then send Email with 5% discount code and checkout button plus WhatsApp..."
              className="flex-1 text-xs rounded-xl bg-background resize-none"
            />
            <div className="flex sm:flex-row md:flex-col gap-2 shrink-0">
              <Button
                type="button"
                disabled={isGeneratingAi}
                onClick={() => handleGenerateAiWorkflow(false)}
                className="h-9 px-4 rounded-xl text-xs font-bold gap-1.5 bg-purple-600 hover:bg-purple-700 text-white"
              >
                {isGeneratingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                AI Generate Draft
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isGeneratingAi}
                onClick={() => handleGenerateAiWorkflow(true)}
                className="h-9 px-4 rounded-xl text-xs font-semibold gap-1.5"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isGeneratingAi && "animate-spin")} />
                Regenerate
              </Button>
            </div>
          </div>
        </div>

        {/* Saved Workflows Switcher */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-muted-foreground uppercase tracking-wider">
              Saved Workflows ({workflows.length})
            </span>
            <span className="text-[11px] text-muted-foreground">
              Click any workflow to edit on canvas • Toggle switch to activate/pause live triggers
            </span>
          </div>

          {isLoading ? (
            <div className="py-4">
              <LoadingSpinner size="sm" label="Loading saved workflows..." />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {workflows.map((wf) => {
                const isSelected = wf.id === activeWorkflow.id;
                return (
                  <div
                    key={wf.id}
                    onClick={() => {
                      setActiveWorkflow(wf);
                      setSelectedNodeId(wf.nodes[0]?.id || "trigger-root");
                      setAiSourceBadge(null);
                      if (wf.aiPrompt) setAiPrompt(wf.aiPrompt);
                    }}
                    className={cn(
                      "rounded-xl border p-3 cursor-pointer transition-all flex items-center justify-between gap-3 bg-background",
                      isSelected
                        ? "border-primary ring-2 ring-primary/15 shadow-xs"
                        : "border-border hover:border-primary/40"
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] font-bold px-1.5 py-0",
                            wf.trigger === "wishlist_added"
                              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                              : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25"
                          )}
                        >
                          {wf.trigger === "wishlist_added" ? "Wishlist" : "Abandoned Cart"}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {wf.nodes.length} steps
                        </span>
                      </div>
                      <p className="text-xs font-bold text-foreground truncate">{wf.name}</p>
                    </div>

                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Switch
                        checked={wf.enabled}
                        onCheckedChange={() => handleToggleSavedWorkflow(wf)}
                        aria-label={`Toggle ${wf.name}`}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteSavedWorkflow(wf)}
                        className="h-7 w-7 rounded-full text-destructive hover:bg-destructive/10"
                        title="Delete workflow"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {/* 3-Pane Draggable Flow Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* PANE 1: Draggable Node Palette */}
          <div className="lg:col-span-3 space-y-3 rounded-2xl border border-border bg-muted/25 p-3.5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Draggable Blocks
              </h4>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Drag onto any slot in the flow canvas or click + Add.
              </p>
            </div>

            <div className="space-y-2">
              {AUTOMATION_PALETTE_BLOCKS.map((block) => {
                const meta = NODE_STYLE_META[block.type];
                const BlockIcon = meta.icon;
                return (
                  <div
                    key={block.type}
                    draggable
                    onDragStart={(e) => {
                      setDragPayload({ kind: "palette", blockType: block.type });
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onDragEnd={() => {
                      setDragPayload(null);
                      setDropTargetIndex(null);
                    }}
                    className="group rounded-xl border border-border bg-card p-2.5 cursor-grab active:cursor-grabbing hover:border-primary/50 hover:shadow-xs transition-all flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-lg shrink-0",
                          meta.iconBg
                        )}
                      >
                        <BlockIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">
                          {block.title}
                        </p>
                        <p className="text-[10px] text-muted-foreground line-clamp-1">
                          {block.subtitle}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => insertNodeAt(block.type, activeWorkflow.nodes.length)}
                      className="h-7 px-2 rounded-lg text-[11px] font-semibold text-primary hover:bg-primary/10 shrink-0"
                    >
                      + Add
                    </Button>
                  </div>
                );
              })}
            </div>

            {/* Workflow Status Quick Card */}
            <div className="rounded-xl border border-border bg-card p-3 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">Workflow Active</Label>
                <Switch
                  checked={activeWorkflow.enabled}
                  onCheckedChange={(checked) =>
                    setActiveWorkflow((prev) => ({ ...prev, enabled: checked }))
                  }
                />
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">
                When active and saved,{" "}
                {activeWorkflow.trigger === "wishlist_added"
                  ? "wishlist updates"
                  : "cart additions"}{" "}
                immediately enqueue this flow in MongoDB.
              </p>
            </div>
          </div>

          {/* PANE 2: Interactive Dot-Grid Flow Canvas */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-slate-50/70 dark:bg-slate-950/40 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] p-4 min-h-[460px]">
            <div className="mb-3 flex items-center justify-between gap-2 bg-card/90 backdrop-blur-xs border border-border rounded-xl px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground truncate">
                  {activeWorkflow.name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {activeWorkflow.nodes.length} connected node(s)
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] font-bold shrink-0",
                  activeWorkflow.enabled
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {activeWorkflow.enabled ? "Live Trigger On" : "Paused"}
              </Badge>
            </div>

            <div className="space-y-1.5">
              {activeWorkflow.nodes.map((node, index) => {
                const meta = NODE_STYLE_META[node.type];
                const NodeIcon = meta.icon;
                const isSelected = node.id === selectedNode?.id;
                const offsetMins = cumulativeMinutesMap.get(node.id) ?? 0;

                return (
                  <React.Fragment key={node.id}>
                    {/* Node Card */}
                    <div
                      draggable={node.type !== "trigger"}
                      onDragStart={(e) => {
                        if (node.type === "trigger") return;
                        setDragPayload({ kind: "existing", nodeId: node.id });
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => {
                        setDragPayload(null);
                        setDropTargetIndex(null);
                      }}
                      onClick={() => setSelectedNodeId(node.id)}
                      className={cn(
                        "rounded-xl border bg-card p-3 transition-all cursor-pointer shadow-xs",
                        meta.ring,
                        isSelected && "ring-2 ring-primary border-primary shadow-md",
                        node.enabled === false && "opacity-55"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {node.type !== "trigger" && (
                            <span
                              className="mt-1 text-muted-foreground cursor-grab active:cursor-grabbing shrink-0"
                              title="Drag to reorder step"
                            >
                              <GripVertical className="h-4 w-4" />
                            </span>
                          )}
                          <span
                            className={cn(
                              "flex h-8 w-8 items-center justify-center rounded-lg shrink-0 shadow-2xs",
                              meta.iconBg
                            )}
                          >
                            {node.type === "trigger" ? (
                              activeWorkflow.trigger === "wishlist_added" ? (
                                <Heart className="h-4 w-4" />
                              ) : (
                                <ShoppingCart className="h-4 w-4" />
                              )
                            ) : (
                              <NodeIcon className="h-4 w-4" />
                            )}
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="outline" className={cn("text-[10px] font-bold px-1.5 py-0", meta.badge)}>
                                {node.type === "trigger"
                                  ? activeWorkflow.trigger === "wishlist_added"
                                    ? "Wishlist Trigger"
                                    : "Abandoned Cart Trigger"
                                  : node.type === "verify_number"
                                    ? "Number Verification"
                                    : node.type.toUpperCase()}
                              </Badge>

                              {node.type === "verify_number" && node.stopIfInvalid !== false && (
                                <Badge variant="secondary" className="text-[10px] font-semibold px-1.5 py-0">
                                  Locks Invalid WA/SMS
                                </Badge>
                              )}

                              {node.type !== "trigger" && node.type !== "verify_number" && (
                                <Badge variant="secondary" className="text-[10px] font-mono px-1.5 py-0">
                                  {formatCumulativeOffset(offsetMins)}
                                </Badge>
                              )}

                              {node.discountOffer && node.discountOffer !== "none" && (
                                <Badge className="bg-rose-600 text-white text-[10px] px-1.5 py-0">
                                  {node.discountOffer}% OFF Code
                                </Badge>
                              )}
                            </div>

                            <p className="text-xs font-bold text-foreground leading-snug">
                              {node.type === "delay"
                                ? formatDelayLabel(node.delayAmount, node.delayUnit)
                                : node.title}
                            </p>

                            {(node.type === "email" ||
                              node.type === "whatsapp" ||
                              node.type === "sms") &&
                              node.messageBody && (
                                <p className="text-[11px] text-muted-foreground line-clamp-1">
                                  {node.messageBody}
                                </p>
                              )}

                            {node.type === "verify_number" && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1">
                                Digits only • Matches profile country code • Fixes {node.defaultCountryCode || "+880"} 01... • Locks invalid WA/SMS
                              </p>
                            )}
                          </div>
                        </div>

                        {node.type !== "trigger" && (
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={index <= 1}
                              onClick={() => shiftNode(node.id, -1)}
                              className="h-6 w-6 rounded-md"
                              title="Move step up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={index >= activeWorkflow.nodes.length - 1}
                              onClick={() => shiftNode(node.id, 1)}
                              className="h-6 w-6 rounded-md"
                              title="Move step down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => removeNode(node.id)}
                              className="h-6 w-6 rounded-md text-destructive hover:bg-destructive/10"
                              title="Remove step"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Drop Zone + Connector Line */}
                    <div
                      onDragOver={(e) => {
                        if (!dragPayload) return;
                        e.preventDefault();
                        setDropTargetIndex(index + 1);
                      }}
                      onDragLeave={() => {
                        if (dropTargetIndex === index + 1) setDropTargetIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropAt(index + 1);
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center transition-all",
                        dragPayload
                          ? "py-2 rounded-xl border-2 border-dashed my-1"
                          : "py-0.5",
                        dropTargetIndex === index + 1
                          ? "border-primary bg-primary/10 text-primary"
                          : dragPayload
                            ? "border-border/80 bg-background/50 text-muted-foreground"
                            : ""
                      )}
                    >
                      {dragPayload ? (
                        <span className="text-[11px] font-semibold">
                          Drop block here (Step #{index + 1})
                        </span>
                      ) : (
                        <div className="flex flex-col items-center">
                          <div className="w-0.5 h-3.5 bg-border" />
                          <div className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* PANE 3: Selected Node Inspector & Template Preview */}
          <div className="lg:col-span-4 rounded-2xl border border-border bg-card p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  Step Configuration
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Customize selected node settings, links &amp; offers
                </p>
              </div>
              {selectedNode && selectedNode.type !== "trigger" && (
                <Switch
                  checked={selectedNode.enabled !== false}
                  onCheckedChange={(checked) => updateSelectedNode({ enabled: checked })}
                />
              )}
            </div>

            {selectedNode?.type === "trigger" && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Workflow Name</Label>
                  <Input
                    value={activeWorkflow.name}
                    onChange={(e) =>
                      setActiveWorkflow((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="h-9 text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Workflow Description</Label>
                  <Textarea
                    value={activeWorkflow.description}
                    onChange={(e) =>
                      setActiveWorkflow((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    rows={2}
                    className="text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Automation Trigger Event</Label>
                  <Select
                    value={activeWorkflow.trigger}
                    onValueChange={(val) =>
                      updateTriggerType(val as AutomationTriggerType)
                    }
                  >
                    <SelectTrigger className="h-9 text-xs rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="abandoned_cart">
                        Abandoned Carts (When registered user adds cart item)
                      </SelectItem>
                      <SelectItem value="wishlist_added">
                        Wishlist Trigger (When registered user saves wishlist item)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Delayed steps automatically verify the customer hasn&apos;t purchased or cleared items before sending.
                  </p>
                </div>
              </div>
            )}

            {selectedNode?.type === "verify_number" && (() => {
              const liveCheck = normalizeAndVerifyMobileNumber(sampleVerifyInput, {
                defaultCountryCode: selectedNode.defaultCountryCode || "+880",
                profileCountry: sampleVerifyCountry,
                matchProfileCountry: selectedNode.matchProfileCountry !== false,
                stripDoubleZero: selectedNode.stripDoubleZero !== false,
              });
              return (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">Default Country Code (Fallback)</Label>
                    <Input
                      value={selectedNode.defaultCountryCode || "+880"}
                      onChange={(e) =>
                        updateSelectedNode({ defaultCountryCode: e.target.value })
                      }
                      placeholder="+880"
                      className="h-9 text-xs font-mono rounded-xl"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                    <div className="pr-2">
                      <Label className="text-xs font-bold">Match User Profile Country Code</Label>
                      <p className="text-[11px] text-muted-foreground">
                        Checks user&apos;s saved country (e.g. Bangladesh → +880, UAE → +971) &amp; locks mismatched country codes.
                      </p>
                    </div>
                    <Switch
                      checked={selectedNode.matchProfileCountry !== false}
                      onCheckedChange={(checked) =>
                        updateSelectedNode({ matchProfileCountry: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                    <div className="pr-2">
                      <Label className="text-xs font-bold">Fix Double Zero (+880 01...)</Label>
                      <p className="text-[11px] text-muted-foreground">
                        Auto-converts +880 01851046320 or 01851046320 to +8801851046320.
                      </p>
                    </div>
                    <Switch
                      checked={selectedNode.stripDoubleZero !== false}
                      onCheckedChange={(checked) =>
                        updateSelectedNode({ stripDoubleZero: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                    <div className="pr-2">
                      <Label className="text-xs font-bold">Stop WhatsApp/SMS if Missing</Label>
                      <p className="text-[11px] text-muted-foreground">
                        Locks &amp; cancels WhatsApp/SMS steps when customer mobile number is missing or invalid (Email still runs).
                      </p>
                    </div>
                    <Switch
                      checked={selectedNode.stopIfInvalid !== false}
                      onCheckedChange={(checked) =>
                        updateSelectedNode({ stopIfInvalid: checked })
                      }
                    />
                  </div>

                  <div className="rounded-xl border border-teal-500/25 bg-teal-500/5 p-3 space-y-2">
                    <Label className="text-[11px] font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Live Number &amp; Country Tester
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Select
                        value={sampleVerifyCountry}
                        onValueChange={setSampleVerifyCountry}
                      >
                        <SelectTrigger className="h-8 text-xs rounded-lg bg-background">
                          <SelectValue placeholder="Profile country" />
                        </SelectTrigger>
                        <SelectContent>
                          {COUNTRY_DIAL_ENTRIES.map((c) => (
                            <SelectItem key={c.code} value={c.name}>
                              {c.name} ({c.dialCode})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        value={sampleVerifyInput}
                        onChange={(e) => setSampleVerifyInput(e.target.value)}
                        placeholder="Try +880 01851046320"
                        className="h-8 text-xs font-mono rounded-lg bg-background"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        "+880 01851046320",
                        "+880 1851046320",
                        "01851046320",
                        "+1 2025550143",
                        "0185abc#@$",
                        "",
                      ].map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSampleVerifyInput(preset)}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-background border border-border hover:border-teal-500"
                        >
                          {preset || "(Empty)"}
                        </button>
                      ))}
                    </div>
                    <div
                      className={cn(
                        "rounded-lg px-2.5 py-2 text-[11px] font-medium border",
                        liveCheck.valid
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                          : "bg-destructive/10 text-destructive border-destructive/25"
                      )}
                    >
                      {liveCheck.valid ? (
                        <span>
                          Valid WhatsApp/SMS: <strong className="font-mono">{liveCheck.formatted}</strong>
                          {liveCheck.expectedCountry ? ` (${liveCheck.expectedCountry})` : ""}
                        </span>
                      ) : (
                        <span>
                          Locked (Blocked): {liveCheck.reason}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {selectedNode?.type === "delay" && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Delay Duration</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={720}
                      value={selectedNode.delayAmount ?? 1}
                      onChange={(e) => {
                        const amt = Math.max(0, Number(e.target.value) || 0);
                        updateSelectedNode({
                          delayAmount: amt,
                          title: formatDelayLabel(amt, selectedNode.delayUnit || "hours"),
                        });
                      }}
                      className="h-9 text-xs rounded-xl"
                    />
                    <Select
                      value={selectedNode.delayUnit || "hours"}
                      onValueChange={(val) => {
                        const unit = val as DelayUnit;
                        updateSelectedNode({
                          delayUnit: unit,
                          title: formatDelayLabel(selectedNode.delayAmount ?? 1, unit),
                        });
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="minutes">Minutes</SelectItem>
                        <SelectItem value="hours">Hours</SelectItem>
                        <SelectItem value="days">Days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "Immediate (0m)", amount: 0, unit: "minutes" as DelayUnit },
                    { label: "30 mins", amount: 30, unit: "minutes" as DelayUnit },
                    { label: "1 hour", amount: 1, unit: "hours" as DelayUnit },
                    { label: "6 hours", amount: 6, unit: "hours" as DelayUnit },
                    { label: "24 hours", amount: 24, unit: "hours" as DelayUnit },
                  ].map((p) => (
                    <Button
                      key={p.label}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateSelectedNode({
                          delayAmount: p.amount,
                          delayUnit: p.unit,
                          title: formatDelayLabel(p.amount, p.unit),
                        })
                      }
                      className="h-7 px-2.5 text-[11px] rounded-lg"
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode?.type === "discount" && (
              <div className="space-y-3">
                <Label className="text-xs font-bold">Auto-Generate Coupon Offer</Label>
                <Select
                  value={selectedNode.discountOffer || "5"}
                  onValueChange={(val) =>
                    updateSelectedNode({
                      discountOffer: val as DiscountOfferPercent,
                      title:
                        val === "10"
                          ? "Auto-Generate 10% Coupon"
                          : val === "5"
                            ? "Auto-Generate 5% Coupon"
                            : "No Auto Coupon",
                    })
                  }
                >
                  <SelectTrigger className="h-9 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">Auto-Generate 5% OFF Coupon ({`{discountCode5}`})</SelectItem>
                    <SelectItem value="10">Auto-Generate 10% OFF Coupon ({`{discountCode10}`})</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Creates a real single-use percentage coupon in MongoDB (`coupons`) when subsequent Email / WhatsApp / SMS steps run.
                </p>
              </div>
            )}

            {selectedNode &&
              (selectedNode.type === "email" ||
                selectedNode.type === "whatsapp" ||
                selectedNode.type === "sms") && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Step Title</Label>
                      <Input
                        value={selectedNode.title}
                        onChange={(e) => updateSelectedNode({ title: e.target.value })}
                        className="h-8 text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Auto Discount Offer</Label>
                      <Select
                        value={selectedNode.discountOffer || "none"}
                        onValueChange={(val) =>
                          updateSelectedNode({
                            discountOffer: val as DiscountOfferPercent,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None</SelectItem>
                          <SelectItem value="5">Auto 5% OFF Code</SelectItem>
                          <SelectItem value="10">Auto 10% OFF Code</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {selectedNode.type === "email" && (
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Email Subject</Label>
                      <Input
                        value={selectedNode.subject || ""}
                        onChange={(e) => updateSelectedNode({ subject: e.target.value })}
                        className="h-8 text-xs font-mono rounded-lg"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-bold">
                        {selectedNode.type.toUpperCase()} Message Template
                      </Label>
                    </div>
                    <Textarea
                      value={selectedNode.messageBody || ""}
                      onChange={(e) =>
                        updateSelectedNode({ messageBody: e.target.value })
                      }
                      rows={5}
                      className="text-xs font-mono rounded-xl leading-relaxed"
                    />
                    <div className="flex flex-wrap gap-1">
                      {QUICK_VARIABLES.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            updateSelectedNode({
                              messageBody: `${selectedNode.messageBody || ""}${
                                selectedNode.messageBody ? " " : ""
                              }${tag}`,
                            })
                          }
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted hover:bg-primary/15 hover:text-primary border border-border transition-colors"
                        >
                          +{tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Email Hyperlink Button Builder */}
                  {selectedNode.type === "email" && (
                    <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                          <Link2 className="h-3.5 w-3.5" />
                          Email Button with Hyperlink
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const lbl = selectedNode.ctaLabel?.trim() || "Complete Order";
                            const url = selectedNode.ctaUrl?.trim() || "{checkoutUrl}";
                            updateSelectedNode({
                              messageBody: `${(selectedNode.messageBody || "").trim()}\n\n[button:${lbl}|${url}]`.trim(),
                            });
                          }}
                          className="h-6 px-2 text-[10px] rounded-md"
                        >
                          + Insert Button Tag
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input
                          value={selectedNode.ctaLabel || ""}
                          onChange={(e) => updateSelectedNode({ ctaLabel: e.target.value })}
                          placeholder="Button Label (e.g. Complete Checkout)"
                          className="h-8 text-xs rounded-lg bg-background"
                        />
                        <Input
                          value={selectedNode.ctaUrl || ""}
                          onChange={(e) => updateSelectedNode({ ctaUrl: e.target.value })}
                          placeholder="{checkoutUrl} or https://..."
                          className="h-8 text-xs font-mono rounded-lg bg-background"
                        />
                      </div>
                    </div>
                  )}

                  {/* Live Rendered Preview */}
                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Live Sample Preview
                    </span>
                    {selectedNode.type === "email" && (
                      <p className="text-xs font-bold text-foreground">
                        {renderTemplate(selectedNode.subject || "", sampleVars)}
                      </p>
                    )}
                    <div className="text-[11px] text-foreground/90 space-y-1.5">
                      {parseEmailButtonsAndText(
                        renderTemplate(
                          selectedNode.messageBody || "",
                          selectedNode.type === "email"
                            ? { ...sampleVars, itemsList: EMAIL_ITEMS_PLACEHOLDER }
                            : sampleVars
                        )
                      ).lines.map((entry, idx) =>
                        entry.type === "button" ? (
                          <div key={idx} className="pt-1 text-center">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-bold text-primary-foreground">
                              {entry.button.label}
                              <ExternalLink className="h-3 w-3" />
                            </span>
                          </div>
                        ) : entry.type === "items_list" ? (
                          <div key={idx} className="py-2 space-y-3 text-center">
                            {sampleEmailItems.map((item, itemIdx) => (
                              <div key={itemIdx} className="flex flex-col items-center gap-1.5">
                                {item.image && (
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    className="h-20 w-20 rounded-lg border border-border bg-white object-contain p-1 shadow-xs"
                                  />
                                )}
                                <p className="text-[11px] text-foreground">
                                  {itemIdx + 1}.{" "}
                                  <strong className="font-bold">{item.name}</strong> x{" "}
                                  {item.quantity}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p key={idx} className="whitespace-pre-line">
                            {entry.text}
                          </p>
                        )
                      )}
                    </div>
                  </div>

                  {/* Quick Test Step Dispatch */}
                  <div className="rounded-xl border border-border p-3 space-y-2 bg-background">
                    <Label className="text-[11px] font-bold">
                      Test This Step Live ({selectedNode.type.toUpperCase()})
                    </Label>
                    <div className="flex gap-2">
                      {selectedNode.type === "email" ? (
                        <Input
                          type="email"
                          value={testEmail}
                          onChange={(e) => setTestEmail(e.target.value)}
                          placeholder="Recipient test email..."
                          className="h-8 text-xs rounded-lg flex-1"
                        />
                      ) : (
                        <Input
                          type="tel"
                          value={testPhone}
                          onChange={(e) => setTestPhone(e.target.value)}
                          placeholder="+8801XXXXXXXXX"
                          className="h-8 text-xs rounded-lg flex-1"
                        />
                      )}
                      <Button
                        type="button"
                        size="sm"
                        disabled={isTestingNode}
                        onClick={handleTestSelectedNode}
                        className="h-8 px-3 rounded-lg text-xs font-bold gap-1"
                      >
                        {isTestingNode ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        Send Test
                      </Button>
                    </div>
                  </div>
                </div>
              )}
          </div>
        </div>

        {/* Execution Queue & Recent Triggered Automation Jobs */}
        <div className="rounded-2xl border border-border bg-muted/20 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Scheduled &amp; Dispatched Automation Jobs ({jobs.length})
                </h4>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Delayed jobs automatically verify cart/order state and execute on 5-min sync or &quot;Run Due Jobs&quot;.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isClearingJobs || jobs.length === 0}
                onClick={handleClearJobs}
                className="h-8 px-3 rounded-xl text-xs font-semibold gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
              >
                {isClearingJobs ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Clean Logs
              </Button>
            </div>
          </div>

          {jobs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No automation jobs triggered yet. Once a logged-in customer adds items to their Cart or Wishlist while an active workflow is saved, jobs appear here.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-border text-[11px] text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">Workflow</th>
                      <th className="py-2 pr-3">Trigger</th>
                      <th className="py-2 pr-3">Channel</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Coupon</th>
                      <th className="py-2 pr-3">Scheduled Run</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedJobs.map((job) => (
                      <tr key={job.id}>
                        <td className="py-2 pr-3 font-medium text-foreground max-w-[180px] truncate">
                          {job.workflowName}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant="outline" className="text-[10px]">
                            {job.trigger === "wishlist_added" ? "Wishlist" : "Abandoned Cart"}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 uppercase font-bold text-[10px]">
                          {job.channel}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {job.userName} {job.userEmail ? `(${job.userEmail})` : ""}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-primary">
                          {job.generatedCouponCode || "—"}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground font-mono text-[11px]">
                          {new Date(job.runAt).toLocaleString()}
                        </td>
                        <td className="py-2 text-right">
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-bold capitalize",
                                job.status === "sent" &&
                                  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
                                job.status === "pending" &&
                                  "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
                                job.status === "failed" &&
                                  "bg-destructive/15 text-destructive border-destructive/30",
                                job.status === "cancelled" && "bg-muted text-muted-foreground"
                              )}
                            >
                              {job.status}
                            </Badge>
                            {job.errorMessage && (
                              <span
                                title={job.errorMessage}
                                className="text-[10px] text-muted-foreground max-w-[180px] truncate"
                              >
                                {job.errorMessage}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border/60 text-xs">
                <div className="text-muted-foreground">
                  Showing{" "}
                  <span className="font-semibold text-foreground">
                    {(jobsPage - 1) * jobsPerPage + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-semibold text-foreground">
                    {Math.min(jobsPage * jobsPerPage, jobs.length)}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">{jobs.length}</span>{" "}
                  jobs
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto">
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Rows:</span>
                    <Select
                      value={String(jobsPerPage)}
                      onValueChange={(val) => {
                        setJobsPerPage(Number(val));
                        setJobsPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 w-16 text-xs rounded-lg bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="20">20</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setJobsPage((p) => Math.max(1, p - 1))}
                      disabled={jobsPage <= 1}
                      className="h-7 w-7 rounded-lg"
                      aria-label="Previous jobs page"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="px-2 font-medium text-foreground">
                      Page {jobsPage} of {totalJobsPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        setJobsPage((p) => Math.min(totalJobsPages, p + 1))
                      }
                      disabled={jobsPage >= totalJobsPages}
                      className="h-7 w-7 rounded-lg"
                      aria-label="Next jobs page"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
