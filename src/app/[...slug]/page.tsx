import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { findOne } from '@/lib/mongodb';
import { sanitizeServerHtml } from '@/lib/security-server';
import { Breadcrumb } from '@/components/breadcrumb';

const DEFAULT_STATIC_PAGES: Record<string, { title: string; defaultContent: string }> = {
  'privacy-policy': {
    title: 'Privacy Policy',
    defaultContent: `
      <h2>Privacy Policy</h2>
      <p>At eMotionView, we are committed to protecting your personal information and your right to privacy. This Privacy Policy applies to all information collected through our website, mobile application, and related services.</p>
      <h3>Information We Collect</h3>
      <p>We collect personal information that you provide to us when registering an account, placing an order, or contacting our support team, such as your name, email address, phone number, and delivery address.</p>
      <h3>How We Use Your Information</h3>
      <p>We use your information to process orders, facilitate deliveries, communicate order updates, and provide high-quality customer service.</p>
    `,
  },
  'terms-and-conditions': {
    title: 'Terms and Conditions',
    defaultContent: `
      <h2>Terms and Conditions</h2>
      <p>Welcome to eMotionView. By accessing or using our website and services, you agree to be bound by these Terms and Conditions.</p>
      <h3>Purchases & Pricing</h3>
      <p>All prices listed on our website are in Bangladeshi Taka (BDT). We reserve the right to modify prices, update product availability, and correct pricing errors at any time.</p>
      <h3>Warranty & Authenticity</h3>
      <p>We sell 100% genuine products sourced through authorized distribution channels. Warranty coverage applies according to official manufacturer specifications.</p>
    `,
  },
  'return-and-refund-policy': {
    title: 'Return and Refund Policy',
    defaultContent: `
      <h2>Return and Refund Policy</h2>
      <p>We strive to ensure your complete satisfaction with every purchase. If you receive a damaged, defective, or incorrect item, you may request an exchange or refund within 7 days of delivery.</p>
      <h3>Return Conditions</h3>
      <p>Products must be returned in their original packaging with all included accessories, manuals, and warranty cards.</p>
    `,
  },
  'emi': {
    title: 'EMI Facilities',
    defaultContent: `
      <h2>EMI (Equated Monthly Installment)</h2>
      <p>Enjoy flexible EMI payment options on eligible credit cards from leading banks in Bangladesh. Choose tenure options ranging from 3 to 36 months during checkout.</p>
    `,
  },
  'warranty': {
    title: 'Warranty Policy',
    defaultContent: `
      <h2>Official Warranty Policy</h2>
      <p>All products sold with official warranty are backed by authorized service centers. Please retain your purchase invoice and warranty card to claim service support.</p>
    `,
  },
  'delivery-policy': {
    title: 'Delivery Policy',
    defaultContent: `
      <h2>Nationwide Delivery Policy</h2>
      <p>We provide home delivery across all 64 districts of Bangladesh. Orders within Dhaka are typically delivered within 24 to 48 hours, while deliveries outside Dhaka take 2 to 4 business days.</p>
    `,
  },
  'support-center': {
    title: 'Support Center',
    defaultContent: `
      <h2>Customer Support Center</h2>
      <p>Our customer service team is available 24/7 to assist you with order inquiries, product recommendations, warranty claims, and technical assistance.</p>
    `,
  },
};

async function getPageData(slugKey: string) {
  let doc: any = null;
  try {
    doc = await findOne('pages', { _id: slugKey } as any);
    if (!doc) {
      doc = await findOne('pages', { slug: slugKey } as any);
    }
  } catch {}

  if (doc) {
    return {
      title: doc.title || DEFAULT_STATIC_PAGES[slugKey]?.title || slugKey,
      content: doc.content || DEFAULT_STATIC_PAGES[slugKey]?.defaultContent || '',
    };
  }

  if (DEFAULT_STATIC_PAGES[slugKey]) {
    return {
      title: DEFAULT_STATIC_PAGES[slugKey].title,
      content: DEFAULT_STATIC_PAGES[slugKey].defaultContent,
    };
  }

  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const slugKey = slug?.join('/') || '';
  const page = await getPageData(slugKey);

  if (!page) {
    return {
      title: 'Page Not Found',
    };
  }

  return {
    title: `${page.title} | eMotionView`,
    description: `${page.title} information and policies at eMotionView.`,
  };
}

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  if (!slug || slug.length === 0) {
    notFound();
  }

  const slugKey = slug.join('/');
  const page = await getPageData(slugKey);

  if (!page) {
    notFound();
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-6">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: page.title },
          ]}
        />
      </div>

      <article className="rounded-2xl border border-border/70 bg-card p-6 md:p-10 shadow-xs">
        <h1 className="font-headline text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-6 pb-4 border-b border-border/60">
          {page.title}
        </h1>

        <div
          className="space-y-4 text-sm md:text-base leading-relaxed text-black dark:text-neutral-100
            [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-black dark:[&_h2]:text-white [&_h2]:mt-8 [&_h2]:pb-2 [&_h2]:border-b [&_h2]:border-border/80 [&_h2]:mb-3.5 [&_h2]:font-headline
            [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-black dark:[&_h3]:text-white [&_h3]:mt-6 [&_h3]:pb-1.5 [&_h3]:border-b [&_h3]:border-border/70 [&_h3]:mb-2.5 [&_h3]:font-headline
            [&_p]:leading-relaxed [&_p]:mb-3 [&_p]:text-black dark:[&_p]:text-neutral-100
            [&_strong]:font-semibold [&_strong]:text-black dark:[&_strong]:text-white
            [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline
            [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_ul]:my-3
            [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_ol]:my-3
            [&_li]:leading-relaxed [&_li]:text-black dark:[&_li]:text-neutral-100"
          dangerouslySetInnerHTML={{ __html: sanitizeServerHtml(page.content) }}
        />
      </article>
    </div>
  );
}
