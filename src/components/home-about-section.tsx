import { defaultHomepageAboutHtml } from '@/lib/placeholder-data';
import { sanitizeServerHtml } from '@/lib/security-server';

interface HomeAboutSectionProps {
  content?: string | null;
  enabled?: boolean;
}

export function HomeAboutSection({ content, enabled = true }: HomeAboutSectionProps) {
  if (enabled === false) return null;
  const rawHtml = (content !== undefined && content !== null) ? content : defaultHomepageAboutHtml;
  if (!rawHtml || !rawHtml.trim()) return null;

  return (
    <section className="py-8 md:py-12">
      <div className="container mx-auto px-3 sm:px-4">
        <div className="w-full rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-md hover:shadow-lg transition-shadow">
          <div
            className="w-full max-w-none space-y-4 text-sm md:text-base leading-relaxed text-black dark:text-neutral-100
              [&_.online-store-about]:w-full [&_.online-store-about]:max-w-none [&_.online-store-about]:space-y-4
              [&_h1]:text-xl [&_h1]:md:text-2xl [&_h1]:font-bold [&_h1]:font-headline [&_h1]:text-black dark:[&_h1]:text-white [&_h1]:pb-2.5 [&_h1]:border-b [&_h1]:border-border [&_h1]:mb-4
              [&_h2]:text-lg [&_h2]:md:text-xl [&_h2]:font-bold [&_h2]:font-headline [&_h2]:text-black dark:[&_h2]:text-white [&_h2]:mt-8 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-border/80 [&_h2]:mb-3.5
              [&_h3]:text-base [&_h3]:md:text-lg [&_h3]:font-bold [&_h3]:font-headline [&_h3]:text-black dark:[&_h3]:text-white [&_h3]:mt-6 [&_h3]:pb-1.5 [&_h3]:border-b [&_h3]:border-border/70 [&_h3]:mb-2.5
              [&_p]:text-black dark:[&_p]:text-neutral-100 [&_p]:mb-3.5 [&_p]:leading-relaxed
              [&_strong]:font-semibold [&_strong]:text-black dark:[&_strong]:text-white
              [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_a]:font-medium
              [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ul]:my-4
              [&_li]:leading-relaxed [&_li]:text-black dark:[&_li]:text-neutral-100"
            dangerouslySetInnerHTML={{ __html: sanitizeServerHtml(rawHtml) }}
          />
        </div>
      </div>
    </section>
  );
}
