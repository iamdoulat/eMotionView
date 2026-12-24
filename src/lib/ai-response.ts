/**
 * Extracts assistant text content from an OpenAI-compatible `/chat/completions` Response.
 * Handles both standard JSON responses and Server-Sent Events (SSE) streaming responses
 * (e.g. providers like Manifest that may return `data: {...}` chunks even without streaming).
 */
export async function readChatCompletionContent(response: Response): Promise<string> {
  const raw = await response.text();
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Standard JSON response
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed);
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content.trim();
    const delta = data?.choices?.[0]?.delta?.content;
    if (typeof delta === 'string') return delta.trim();
    return '';
  }

  // SSE streaming response (`data: {...}\n\ndata: [DONE]`)
  if (trimmed.startsWith('data:')) {
    const chunks: string[] = [];
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const cleaned = line.trim();
      if (!cleaned.startsWith('data:')) continue;
      const payload = cleaned.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const choice = parsed?.choices?.[0];
        if (typeof choice?.delta?.content === 'string') {
          chunks.push(choice.delta.content);
        } else if (typeof choice?.message?.content === 'string') {
          chunks.push(choice.message.content);
        }
      } catch {
        // Ignore malformed SSE chunk
      }
    }
    return chunks.join('').trim();
  }

  return trimmed;
}
