import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { runStoreAiCompletion } from '@/lib/ai-server';
import {
  type AutomationWorkflow,
  makeNodeId,
  normalizeWorkflowNodes,
  parseWorkflowPromptLocally,
} from '@/lib/automation-workflows';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractJsonObject(text: string): Record<string, any> | null {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const promptText = String(body?.prompt || '').trim();
    const regenerate = Boolean(body?.regenerate);

    if (!promptText) {
      return NextResponse.json(
        { error: 'Please enter plain-text workflow instructions.' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are an eCommerce Marketing Automation Architect for eMotionView.
Convert the admin's plain-text instruction into a structured JSON workflow ONLY (no markdown prose).
Schema:
{
  "name": "Short workflow name",
  "description": "1-sentence summary",
  "trigger": "abandoned_cart" | "wishlist_added",
  "nodes": [
    {
      "type": "verify_number" | "delay" | "discount" | "email" | "whatsapp" | "sms",
      "title": "Step title",
      "defaultCountryCode": "+880",
      "matchProfileCountry": true,
      "stripDoubleZero": true,
      "stopIfInvalid": true,
      "delayAmount": 1,
      "delayUnit": "minutes" | "hours" | "days",
      "discountOffer": "none" | "5" | "10",
      "subject": "Email subject if type is email",
      "messageBody": "Message template using {customerName}, {storeName}, {itemsList}, {cartTotal}, {checkoutUrl}, {cartUrl}, {wishlistUrl}, {discountCode}, {discountPercent}, {discountCode5}, {discountCode10}, and for email CTA buttons use [button:Button Label|{checkoutUrl}]",
      "ctaLabel": "Email button label if type is email",
      "ctaUrl": "{checkoutUrl} or {wishlistUrl}"
    }
  ]
}
Rules:
- Put nodes in exact execution order (immediate actions before delay nodes, delayed actions after delay nodes).
- If the prompt asks for 5% or 10% discount code, set discountOffer to "5" or "10" and include {discountCode5}, {discountCode10}, or {discountCode}.
- For email nodes, include a button link like [button:Complete Checkout|{checkoutUrl}].
- Output ONLY valid JSON.`;

    let aiResultText = '';
    let provider = 'Built-in Smart Parser';
    let model = 'rule-engine';
    let source: 'ai' | 'fallback' = 'fallback';

    try {
      const completion = await runStoreAiCompletion({
        systemPrompt,
        userPrompt: regenerate
          ? `${promptText}\n\n(Regenerate with fresh copy variations and clear step structure.)`
          : promptText,
        temperature: regenerate ? 0.85 : 0.45,
        maxTokens: 1200,
      });
      aiResultText = completion.text;
      provider = completion.provider;
      model = completion.model;
    } catch (aiErr: any) {
      console.warn('AI workflow provider unavailable, using local parser fallback:', aiErr?.message);
    }

    const parsedJson = aiResultText ? extractJsonObject(aiResultText) : null;
    const nowIso = new Date().toISOString();

    let draftWorkflow: AutomationWorkflow;

    if (parsedJson && Array.isArray(parsedJson.nodes) && parsedJson.nodes.length > 0) {
      source = 'ai';
      const trigger =
        parsedJson.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart';
      draftWorkflow = {
        id: makeNodeId('wf-draft'),
        name: String(parsedJson.name || 'AI Generated Workflow').trim().slice(0, 120),
        description: String(parsedJson.description || promptText).trim().slice(0, 400),
        trigger,
        enabled: true,
        aiPrompt: promptText,
        isAiDraft: true,
        nodes: normalizeWorkflowNodes(parsedJson.nodes, trigger),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    } else {
      const localParsed = parseWorkflowPromptLocally(promptText);
      draftWorkflow = {
        id: makeNodeId('wf-draft'),
        name: localParsed.name,
        description: localParsed.description,
        trigger: localParsed.trigger,
        enabled: true,
        aiPrompt: promptText,
        isAiDraft: true,
        nodes: localParsed.nodes,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    return NextResponse.json({
      success: true,
      source,
      provider,
      model,
      workflow: draftWorkflow,
    });
  } catch (error: any) {
    console.error('AI workflow generate error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to generate AI workflow' },
      { status: 500 }
    );
  }
}
