import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { runStoreAiCompletion } from '@/lib/ai-server';

const generateSchema = z.object({
  type: z.enum(['product-description', 'category-description', 'seo-meta', 'custom']).default('custom'),
  targetName: z.string().trim().min(1).max(200),
  prompt: z.string().trim().max(4000).optional(),
  context: z.record(z.string(), z.unknown()).optional().default({}),
});

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'ai:execute');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const body = await req.json();
    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return apiJsonResponse(
        req,
        { error: parsed.error.issues[0]?.message || 'Invalid AI generation payload.' },
        { status: 400, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    const { type, targetName, prompt, context } = parsed.data;
    const systemPrompt =
      'You are an eCommerce catalog & marketing assistant for eMotionView. Produce clear, accurate, conversion-focused copy.';

    let userPrompt = prompt || '';
    if (!userPrompt) {
      if (type === 'product-description') {
        userPrompt = `Write a concise, engaging product description in clean HTML (<p>, <ul>, <li>, <strong>) for "${targetName}". Brand: ${String(context.brand || 'Official')}.`;
      } else if (type === 'category-description') {
        userPrompt = `Write a 2-paragraph SEO-friendly store category description for "${targetName}".`;
      } else if (type === 'seo-meta') {
        userPrompt = `Write an SEO meta description (135-155 chars, no quotes) for "${targetName}".`;
      } else {
        userPrompt = `Generate helpful eCommerce copy for "${targetName}".`;
      }
    }

    const result = await runStoreAiCompletion({ systemPrompt, userPrompt });

    return apiJsonResponse(
      req,
      {
        data: {
          text: result.text,
          provider: result.provider,
          model: result.model,
          type,
        },
      },
      { headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'AI execution failed.' },
      { status: 502, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
