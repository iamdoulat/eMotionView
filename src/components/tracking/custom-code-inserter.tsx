import React from 'react';
import Script from 'next/script';

interface ParsedScriptTag {
  src?: string;
  type?: string;
  async?: boolean;
  defer?: boolean;
  content: string;
}

interface ParsedMetaOrLink {
  tag: 'meta' | 'link' | 'style';
  attrs: Record<string, string>;
  content?: string;
}

function parseAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrString)) !== null) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = value;
  }
  return attrs;
}

function extractCustomScripts(html: string): { scripts: ParsedScriptTag[]; remainingHtml: string } {
  if (!html || typeof html !== 'string') {
    return { scripts: [], remainingHtml: '' };
  }

  const scripts: ParsedScriptTag[] = [];
  const remainingHtml = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (_fullMatch, attrStr: string, inner: string) => {
      const attrs = parseAttributes(attrStr || '');
      scripts.push({
        src: attrs.src,
        type: attrs.type,
        async: 'async' in attrs,
        defer: 'defer' in attrs,
        content: inner ? inner.trim() : '',
      });
      return '';
    }
  );

  return { scripts, remainingHtml: remainingHtml.trim() };
}

function extractHeadElements(html: string): ParsedMetaOrLink[] {
  const elements: ParsedMetaOrLink[] = [];
  if (!html) return elements;

  // Match <meta ...>
  const metaRe = /<meta\b([^>]*?)\s*\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(html)) !== null) {
    const attrs = parseAttributes(m[1] || '');
    if (Object.keys(attrs).length > 0) {
      elements.push({ tag: 'meta', attrs });
    }
  }

  // Match <link ...>
  const linkRe = /<link\b([^>]*?)\s*\/?>/gi;
  while ((m = linkRe.exec(html)) !== null) {
    const attrs = parseAttributes(m[1] || '');
    if (Object.keys(attrs).length > 0) {
      elements.push({ tag: 'link', attrs });
    }
  }

  // Match <style ...>...</style>
  const styleRe = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
  while ((m = styleRe.exec(html)) !== null) {
    const attrs = parseAttributes(m[1] || '');
    elements.push({ tag: 'style', attrs, content: m[2] || '' });
  }

  return elements;
}

/**
 * Renders Custom Header Code safely inside <head>.
 * Meta/link/style elements render directly into <head>; scripts execute reliably via Next.js <Script>.
 */
export function CustomHeadCode({ code, enabled }: { code?: string; enabled?: boolean }) {
  if (!enabled || !code || !code.trim()) return null;

  const { scripts, remainingHtml } = extractCustomScripts(code);
  const headElements = extractHeadElements(remainingHtml);

  return (
    <>
      {headElements.map((el, idx) => {
        if (el.tag === 'meta') {
          return <meta key={`custom-head-meta-${idx}`} {...(el.attrs as any)} />;
        }
        if (el.tag === 'link') {
          return <link key={`custom-head-link-${idx}`} {...(el.attrs as any)} />;
        }
        if (el.tag === 'style' && el.content) {
          return (
            <style
              key={`custom-head-style-${idx}`}
              dangerouslySetInnerHTML={{ __html: el.content }}
            />
          );
        }
        return null;
      })}

      {scripts.map((s, idx) => {
        if (s.type === 'application/ld+json' && s.content) {
          return (
            <script
              key={`custom-head-jsonld-${idx}`}
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: s.content }}
            />
          );
        }
        if (s.src) {
          return (
            <Script
              key={`custom-head-ext-${idx}`}
              id={`custom-head-ext-${idx}`}
              src={s.src}
              strategy="afterInteractive"
            />
          );
        }
        if (s.content) {
          return (
            <Script
              key={`custom-head-inline-${idx}`}
              id={`custom-head-inline-${idx}`}
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{ __html: s.content }}
            />
          );
        }
        return null;
      })}
    </>
  );
}

/**
 * Renders Custom Body (top) or Custom Footer (bottom) code inside <body>.
 * Non-script HTML renders in DOM and any <script> tags execute cleanly via Next.js <Script>.
 */
export function CustomBodyOrFooterCode({
  slot,
  code,
  enabled,
}: {
  slot: 'body' | 'footer';
  code?: string;
  enabled?: boolean;
}) {
  if (!enabled || !code || !code.trim()) return null;

  const { scripts, remainingHtml } = extractCustomScripts(code);

  return (
    <>
      {remainingHtml && (
        <div
          data-custom-slot={slot}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: remainingHtml }}
        />
      )}

      {scripts.map((s, idx) => {
        if (s.type === 'application/ld+json' && s.content) {
          return (
            <script
              key={`custom-${slot}-jsonld-${idx}`}
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: s.content }}
            />
          );
        }
        if (s.src) {
          return (
            <Script
              key={`custom-${slot}-ext-${idx}`}
              id={`custom-${slot}-ext-${idx}`}
              src={s.src}
              strategy="afterInteractive"
            />
          );
        }
        if (s.content) {
          return (
            <Script
              key={`custom-${slot}-inline-${idx}`}
              id={`custom-${slot}-inline-${idx}`}
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{ __html: s.content }}
            />
          );
        }
        return null;
      })}
    </>
  );
}
