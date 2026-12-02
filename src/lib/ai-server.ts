import 'server-only';
import { findOne } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import { assertSafePublicUrl, readResponseTextWithLimit } from '@/lib/security-server';

export type StoreAiConfig = {
  aiEnabled: boolean;
  aiProviderName: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiDefaultModel: string;
};

export async function getActiveStoreAiConfig(): Promise<StoreAiConfig> {
  const fallback: StoreAiConfig = {
    aiEnabled: true,
    aiProviderName: 'OpenAI',
    aiBaseUrl: 'https://manifest.uddoktasoft.com/v1',
    aiApiKey: '',
    aiDefaultModel: 'auto',
  };

  try {
    const settingsDoc = await findOne('settings', { _id: 'general' } as any);
    if (!settingsDoc) return fallback;

    const rawProviders = settingsDoc.aiProviders || {};
    const activeName = settingsDoc.aiProviderName || 'OpenAI';
    const providerData = rawProviders[activeName] || rawProviders['OpenAI'] || {};

    return {
      aiEnabled: settingsDoc.aiEnabled ?? true,
      aiProviderName: settingsDoc.aiProviderName || providerData.name || 'OpenAI',
      aiBaseUrl: decryptSecret(settingsDoc.aiBaseUrl || providerData.baseUrl || '') || fallback.aiBaseUrl,
      aiApiKey: decryptSecret(settingsDoc.aiApiKey || providerData.apiKey || ''),
      aiDefaultModel: settingsDoc.aiDefaultModel || providerData.defaultModel || 'auto',
    };
  } catch {
    return fallback;
  }
}

export async function runStoreAiCompletion(input: {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ text: string; provider: string; model: string }> {
  const config = await getActiveStoreAiConfig();
  if (!config.aiEnabled) {
    throw new Error('Store AI integration is currently disabled.');
  }
  if (!config.aiBaseUrl) {
    throw new Error('No active AI provider Base URL is configured.');
  }

  const cleanBaseUrl = config.aiBaseUrl.trim().replace(/\/+$/, '');
  const endpoint = cleanBaseUrl.endsWith('/chat/completions')
    ? cleanBaseUrl
    : `${cleanBaseUrl}/chat/completions`;

  await assertSafePublicUrl(endpoint, { allowLocalhost: true });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.aiApiKey && config.aiApiKey.trim()) {
    headers['Authorization'] = `Bearer ${config.aiApiKey.trim()}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.aiDefaultModel || 'auto',
      messages: [
        { role: 'system', content: input.systemPrompt },
        { role: 'user', content: input.userPrompt },
      ],
      temperature: input.temperature ?? 0.7,
      max_tokens: input.maxTokens ?? 800,
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const errText = await readResponseTextWithLimit(res, 16_384).catch(() => '');
    throw new Error(`AI provider returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`);
  }

  const rawBody = await readResponseTextWithLimit(res, 1024 * 1024);
  const data = JSON.parse(rawBody);
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('AI provider returned an empty response.');
  }

  return {
    text,
    provider: config.aiProviderName,
    model: config.aiDefaultModel,
  };
}
