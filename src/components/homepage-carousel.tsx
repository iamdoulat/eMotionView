
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '@/components/ui/carousel';
import type { HeroBanner } from '@/lib/placeholder-data';
import Autoplay from "embla-carousel-autoplay";
import { cn } from '@/lib/utils';

interface HomepageCarouselProps {
    banners: HeroBanner[];
    fullWidth?: boolean;
}

export function HomepageCarousel({ banners, fullWidth = false }: HomepageCarouselProps) {
    const [api, setApi] = useState<CarouselApi>()
    const [current, setCurrent] = useState(0)

    useEffect(() => {
        if (!api) {
            return
        }

        setCurrent(api.selectedScrollSnap())

        const onSelect = () => {
            setCurrent(api.selectedScrollSnap())
        }
        
        api.on("select", onSelect)

        return () => {
            api.off("select", onSelect)
        }
    }, [api])

    const scrollTo = useCallback((index: number) => {
        api?.scrollTo(index);
    }, [api]);

    return (
        <div className="w-full relative group/carousel">
            <Carousel
                setApi={setApi}
                opts={{ loop: true }}
                plugins={[
                    Autoplay({
                        delay: 5000,
                        stopOnInteraction: true,
                    }),
                ]}
                className="w-full rounded-xl overflow-hidden border border-border/60 shadow-xs"
            >
                <CarouselContent>
                    {banners.map((banner, index) => (
                        <CarouselItem key={banner.id}>
                            <div className="relative w-full group">
                                <Image
                                    src={banner.image || 'https://placehold.co/900x440.png'}
                                    alt={banner.headline || `Hero Banner ${index + 1}`}
                                    width={fullWidth ? 1440 : 900}
                                    height={fullWidth ? 500 : 440}
                                    className={cn(
                                        "w-full h-auto object-cover",
                                        fullWidth && "max-h-[300px] sm:max-h-[420px] lg:max-h-[520px]"
                                    )}
                                    data-ai-hint="gadget festival sale"
                                    priority={banner.id === banners[0].id}
                                />
                                { (banner.headline || banner.subheadline || banner.buttonText) &&
                                <div className="absolute inset-0 p-8 md:p-16 flex flex-col justify-center items-start bg-black/25">
                                    {banner.headline && (
                                        <h1 className="font-headline text-3xl font-bold tracking-tight text-white sm:text-5xl max-w-md drop-shadow-sm">
                                            {banner.headline}
                                        </h1>
                                    )}
                                    {banner.subheadline && (
                                        <p className="mt-4 text-lg leading-8 text-neutral-200 max-w-md hidden sm:block">
                                            {banner.subheadline}
                                        </p>
                                    )}
                                    {banner.buttonText && banner.link && (
                                        <div className="mt-6">
                                            <Button asChild size="lg" className="rounded-full shadow-md">
                                                <Link href={banner.link}>{banner.buttonText}</Link>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                }
                            </div>
                        </CarouselItem>
                    ))}
                </CarouselContent>
                {banners.length > 1 && (
                    <>
                        <CarouselPrevious className="left-3 hidden sm:flex opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-200 bg-background/80 backdrop-blur-sm border-border/70 hover:bg-background" />
                        <CarouselNext className="right-3 hidden sm:flex opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-200 bg-background/80 backdrop-blur-sm border-border/70 hover:bg-background" />
                    </>
                )}
            </Carousel>
            <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex gap-2 bg-black/25 backdrop-blur-xs px-2.5 py-1.5 rounded-full">
                {banners.map((_, index) => (
                    <button
                        key={index}
                        onClick={() => scrollTo(index)}
                        className={cn(
                            "h-2 rounded-full transition-all duration-300",
                            current === index ? "w-5 bg-white shadow-xs" : "w-2 bg-white/50 hover:bg-white/80"
                        )}
                        aria-label={`Go to slide ${index + 1}`}
                    />
                ))}
            </div>
        </div>
    );
}
