"use client";

import { usePathname } from 'next/navigation';

interface WhatsAppChatProps {
  enabled?: boolean;
  chatUrl?: string;
}

export function normalizeWhatsAppUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  const digits = value.replace(/[^0-9]/g, '');
  if (digits.length >= 6) {
    return `https://wa.me/${digits}`;
  }
  return '';
}

export function WhatsAppChat({ enabled = false, chatUrl = '' }: WhatsAppChatProps) {
  const pathname = usePathname() || '/';
  const isHiddenRoute = pathname.startsWith('/admin') || pathname.startsWith('/invoice');
  const href = normalizeWhatsAppUrl(chatUrl || process.env.NEXT_PUBLIC_WHATSAPP_CHAT_URL);

  if (!enabled || !href || isHiddenRoute) {
    return null;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      title="Chat with us on WhatsApp"
      className="fixed right-[14px] bottom-[88px] md:right-5 md:bottom-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-[#25D366]/35 ring-2 ring-white/80 transition-transform duration-200 hover:scale-105 hover:bg-[#20bd5a] focus:outline-none focus:ring-4 focus:ring-[#25D366]/40"
    >
      <svg
        viewBox="0 0 32 32"
        className="h-7 w-7 fill-current"
        aria-hidden="true"
      >
        <path d="M16.004 3C9.373 3 4 8.373 4 15.004c0 2.633.848 5.069 2.286 7.049L4.79 27.61l5.713-1.498a11.94 11.94 0 0 0 5.501 1.342C22.635 27.454 28 22.081 28 15.45 28 8.819 22.635 3 16.004 3zm0 22.054a9.95 9.95 0 0 1-5.072-1.387l-.364-.216-3.39.889.905-3.304-.237-.376a9.96 9.96 0 0 1-1.529-5.306C6.317 9.66 10.66 5.317 16.004 5.317c5.344 0 9.687 4.343 9.687 9.687 0 5.344-4.343 10.05-9.687 10.05zm5.312-7.535c-.291-.146-1.722-.85-1.989-.947-.267-.097-.461-.146-.655.146-.194.291-.752.947-.922 1.141-.17.194-.34.218-.631.073-.291-.146-1.229-.453-2.341-1.445-.865-.772-1.45-1.725-1.62-2.016-.17-.291-.018-.448.128-.593.131-.13.291-.34.437-.51.146-.17.194-.291.291-.485.097-.194.049-.364-.024-.51-.073-.146-.655-1.578-.898-2.16-.236-.567-.477-.49-.655-.499-.17-.008-.364-.01-.558-.01s-.51.073-.777.364c-.267.291-1.019.995-1.019 2.427s1.044 2.815 1.19 3.009c.146.194 2.054 3.137 4.977 4.399.695.3 1.238.479 1.661.613.698.222 1.333.19 1.835.115.56-.084 1.722-.704 1.965-1.384.243-.68.243-1.262.17-1.384-.073-.121-.267-.194-.558-.34z" />
      </svg>
    </a>
  );
}
