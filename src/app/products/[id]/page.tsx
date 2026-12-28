

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/breadcrumb';
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getCachedDeliveryServices, getCachedProductDetail } from '@/lib/public-data';
import {
  type DeliveryServiceColor,
  type DeliveryServiceIcon,
} from '@/lib/delivery-services';
import { sanitizeServerHtml } from '@/lib/security-server';
import type { Product, ProductQuestion, Review, Brand } from '@/lib/placeholder-data';
import { Reviews } from '@/components/reviews';
import { ProductQuestions } from '@/components/product-questions';
import { ProductDetailsClient } from '@/components/product-details-client';
import { ProductNavTabs } from '@/components/product-nav-tabs';
import { RecentlyViewedProducts } from '@/components/recently-viewed-products';
import { formatVideoEmbedUrl } from '@/lib/video-utils';
import {
  Truck,
  ShieldCheck,
  RotateCcw,
  PhoneCall,
  CreditCard,
  Clock,
  PackageCheck,
  Headphones,
  Sparkles,
  Sliders,
  FileText,
  HelpCircle,
  Video as VideoIcon,
  MessageSquare
} from 'lucide-react';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id: slug } = await params;
  const detail = await getCachedProductDetail(slug);
  if (!detail?.product) {
    return { title: 'Product Not Found' };
  }
  const { product } = detail;
  const plainDesc = (product.description || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return {
    title: product.name,
    description: plainDesc || `${product.name} available at best price.`,
    openGraph: {
      title: product.name,
      description: plainDesc || undefined,
      ...(product.images?.[0] ? { images: [{ url: product.images[0] }] } : {}),
    },
  };
}

const DELIVERY_COLOR_MAP: Record<DeliveryServiceColor, string> = {
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  primary: 'bg-primary/10 text-primary',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

function renderDeliveryIcon(icon: DeliveryServiceIcon) {
  switch (icon) {
    case 'truck':
      return <Truck className="h-4 w-4" />;
    case 'credit-card':
      return <CreditCard className="h-4 w-4" />;
    case 'rotate-ccw':
      return <RotateCcw className="h-4 w-4" />;
    case 'clock':
      return <Clock className="h-4 w-4" />;
    case 'package-check':
      return <PackageCheck className="h-4 w-4" />;
    case 'headphones':
      return <Headphones className="h-4 w-4" />;
    default:
      return <ShieldCheck className="h-4 w-4" />;
  }
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  const [detail, deliveryServices] = await Promise.all([
    getCachedProductDetail(slug),
    getCachedDeliveryServices(),
  ]);

  if (!detail?.product) {
    notFound();
  }

  const productWithCalculatedRating = detail.product as Product;
  const product = productWithCalculatedRating;
  const approvedReviews = (detail.approvedReviews || []) as Review[];
  const productQuestions = ((detail as any).productQuestions || []) as ProductQuestion[];
  const averageRating = detail.averageRating || 0;
  const productBrand = (detail.productBrand || undefined) as Brand | undefined;


  return (
    <div className="bg-background pb-20 md:pb-24">
      <div className="container mx-auto px-4 py-6">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: 'Products', href: '/products' },
            ...(productBrand ? [{ label: productBrand.name, href: `/brand/${productBrand.permalink}` }] : []),
            { label: product.name, href: `/products/${product.permalink}` },
          ]}
        />

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-9">
            <ProductDetailsClient product={productWithCalculatedRating} brand={productBrand} />
          </div>

          {/* Right Delivery & Customer Assurance Column (also stacked cleanly on mobile/tablet) */}
          <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 items-start">
            {/* Delivery & Assurance Card */}
            <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Truck className="h-4 w-4 text-primary" />
                {deliveryServices.sectionTitle || 'Delivery & Services'}
              </h3>

              <div className="space-y-3 text-xs">
                {deliveryServices.items
                  .filter((item) => item.enabled !== false)
                  .map((item, idx, arr) => (
                    <div
                      key={item.id || idx}
                      className={
                        idx < arr.length - 1
                          ? 'flex items-start gap-2.5 pb-2.5 border-b border-border/60'
                          : 'flex items-start gap-2.5'
                      }
                    >
                      <div
                        className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          DELIVERY_COLOR_MAP[item.color || 'primary'] || DELIVERY_COLOR_MAP.primary
                        }`}
                      >
                        {renderDeliveryIcon(item.icon || 'shield-check')}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{item.title}</div>
                        {item.description && (
                          <div className="text-muted-foreground text-[11px] mt-0.5 whitespace-pre-line">
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              {/* Support hotline */}
              {deliveryServices.showSupportHotline && Boolean(deliveryServices.supportPhone?.trim()) && (
                <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <PhoneCall className="h-3.5 w-3.5 text-primary" />
                    {deliveryServices.supportLabel || 'Need Help?'}
                  </span>
                  <a
                    href={`tel:${deliveryServices.supportPhone.replace(/\s+/g, '')}`}
                    className="font-bold text-primary hover:underline"
                  >
                    {deliveryServices.supportPhone}
                  </a>
                </div>
              )}
            </div>

            {/* Club Points & Member Perk Card */}
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 shadow-xs text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-primary">
                <Sparkles className="h-4 w-4" />
                <span>Earn Club Points</span>
              </div>
              <p className="text-muted-foreground leading-relaxed text-[11px]">
                Earn points on this purchase to unlock tier discounts and redeem cashback on future orders.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-9 flex flex-col gap-10">
            {(() => {
              const videoEmbedUrl = formatVideoEmbedUrl(product.videoUrl);
              const navTabs = [
                { id: "specification", label: "Specification" },
                { id: "description", label: "Description" },
                { id: "questions", label: "Questions" },
                ...(videoEmbedUrl ? [{ id: "video", label: "Video" }] : []),
                { id: "reviews", label: "Reviews" },
              ];

              return (
                <>
                  <ProductNavTabs tabs={navTabs} />

                  <section id="specification" className="scroll-mt-44 md:scroll-mt-36">
                    <div className="flex items-center gap-2 mb-4">
                      <Sliders className="h-5 w-5 text-primary" />
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Specification</h2>
                    </div>
                    <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
                      <CardHeader className="bg-muted/40 py-3.5 px-6 border-b">
                        <CardTitle className="text-sm font-semibold">General Information & Technical Specs</CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <Table>
                          <TableBody>
                            {Object.entries(product.specifications || {}).map(([key, value], idx) => (
                              <TableRow key={key} className={idx % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                                <TableCell className="font-semibold text-xs sm:text-sm text-foreground w-1/3 py-3 px-6 border-r border-border/40">
                                  {key}
                                </TableCell>
                                <TableCell className="text-xs sm:text-sm text-muted-foreground py-3 px-4 sm:px-6 break-words" dangerouslySetInnerHTML={{ __html: sanitizeServerHtml(String(value ?? '')) }} />
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </CardContent>
                    </Card>
                  </section>

                  <section id="description" className="scroll-mt-44 md:scroll-mt-36">
                    <div className="flex items-center gap-2 mb-4">
                      <FileText className="h-5 w-5 text-primary" />
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Product Overview & Features</h2>
                    </div>
                    <Card className="rounded-2xl border-border/80 shadow-xs">
                      <CardContent className="p-6 sm:p-8">
                        <div
                          className="prose prose-sm sm:prose-base dark:prose-invert max-w-none text-foreground/90 leading-relaxed"
                          dangerouslySetInnerHTML={{ __html: sanitizeServerHtml(product.description) }}
                        />
                      </CardContent>
                    </Card>
                  </section>

                  <section id="questions" className="scroll-mt-44 md:scroll-mt-36">
                    <div className="flex items-center gap-2 mb-4">
                      <HelpCircle className="h-5 w-5 text-primary" />
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Questions & Answers</h2>
                    </div>
                    <ProductQuestions productId={product.id} questions={productQuestions} />
                  </section>

                  {videoEmbedUrl && (
                    <section id="video" className="scroll-mt-44 md:scroll-mt-36">
                      <div className="flex items-center gap-2 mb-4">
                        <VideoIcon className="h-5 w-5 text-primary" />
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Product Video Showcase</h2>
                      </div>
                      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
                        <CardHeader className="py-4 px-6 border-b bg-muted/20">
                          <CardTitle className="text-sm font-semibold">Official Product Video</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6">
                          <div className="aspect-video max-w-3xl mx-auto rounded-xl overflow-hidden shadow-xs border bg-black">
                            <iframe
                              className="w-full h-full"
                              src={videoEmbedUrl}
                              title={`${product.name} Video Showcase`}
                              frameBorder="0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            ></iframe>
                          </div>
                        </CardContent>
                      </Card>
                    </section>
                  )}

                  <section id="reviews" className="scroll-mt-44 md:scroll-mt-36">
                    <div className="flex items-center gap-2 mb-4">
                      <MessageSquare className="h-5 w-5 text-primary" />
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Customer Reviews</h2>
                    </div>
                    <Reviews productId={product.id} reviews={approvedReviews} averageRating={averageRating} />
                  </section>
                </>
              );
            })()}
          </div>

          {/* Right Column: Visitor Recent View (Last 4 Products) */}
          <div className="lg:col-span-3 lg:sticky lg:top-28">
            <RecentlyViewedProducts
              currentProduct={{
                id: product.id,
                permalink: product.permalink || product.id,
                name: product.name,
                price: Number(product.price || 0),
                originalPrice: product.originalPrice ? Number(product.originalPrice) : undefined,
                discountPercentage: product.discountPercentage ? Number(product.discountPercentage) : undefined,
                image: product.images?.[0] || '',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

