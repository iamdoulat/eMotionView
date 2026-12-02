export type ParsedTawkConfig = {
  propertyId: string;
  widgetId: string;
  embedUrl: string;
  directChatUrl: string;
};

const PROPERTY_ID_RE = /^[a-zA-Z0-9]{10,64}$/;
const WIDGET_ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;

/**
 * Parses a Tawk.to chat URL, embed script URL, full <script> embed snippet,
 * or "<propertyId>/<widgetId>" pair into normalized safe Tawk.to URLs.
 */
export function parseTawkChatUrl(rawInput?: string | null): ParsedTawkConfig | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. Extract URL if a full <script> snippet was pasted
  const scriptSrcMatch = trimmed.match(/https?:\/\/(?:embed\.tawk\.to|tawk\.to\/chat)\/([a-zA-Z0-9]+)\/([a-zA-Z0-9_-]+)/i);
  if (scriptSrcMatch) {
    const [, propertyId, widgetId] = scriptSrcMatch;
    if (PROPERTY_ID_RE.test(propertyId) && WIDGET_ID_RE.test(widgetId)) {
      return {
        propertyId,
        widgetId,
        embedUrl: `https://embed.tawk.to/${propertyId}/${widgetId}`,
        directChatUrl: `https://tawk.to/chat/${propertyId}/${widgetId}`,
      };
    }
  }

  // 2. Match plain "propertyId/widgetId"
  const pairMatch = trimmed.match(/^([a-zA-Z0-9]+)\/([a-zA-Z0-9_-]+)$/);
  if (pairMatch) {
    const [, propertyId, widgetId] = pairMatch;
    if (PROPERTY_ID_RE.test(propertyId) && WIDGET_ID_RE.test(widgetId)) {
      return {
        propertyId,
        widgetId,
        embedUrl: `https://embed.tawk.to/${propertyId}/${widgetId}`,
        directChatUrl: `https://tawk.to/chat/${propertyId}/${widgetId}`,
      };
    }
  }

  return null;
}
