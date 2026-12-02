"use client";

import Image from 'next/image';
import Link from 'next/link';
import { Clock, Mail, Phone, ArrowRight, Cog } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface MaintenancePageProps {
  storeName: string;
  logoUrl?: string;
  title?: string;
  message?: string;
  estimatedTime?: string;
  phone?: string;
  email?: string;
}

export function MaintenancePage({
  storeName,
  logoUrl,
  title = 'Site Under Construction',
  message = 'We are currently performing scheduled maintenance and upgrading our store. Please check back shortly!',
  estimatedTime,
  phone,
  email,
}: MaintenancePageProps) {
  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-background via-secondary/40 to-purple-50/40 dark:to-purple-950/20 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle decorative background orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-28 h-80 w-80 rounded-full bg-purple-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-28 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl"
      />

      <Card className="relative z-10 w-full max-w-xl border border-border/80 bg-card/95 backdrop-blur-md shadow-xl rounded-2xl overflow-hidden">
        {/* Top gradient accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600" />

        <CardContent className="p-6 sm:p-10 text-center space-y-6">
          {/* Store Logo / Brand */}
          <div className="flex justify-center">
            {logoUrl ? (
              <div className="dark:bg-white/95 dark:px-3 dark:py-1.5 dark:rounded-xl">
                <Image
                  src={logoUrl}
                  alt={storeName}
                  width={160}
                  height={44}
                  className="h-10 w-auto object-contain"
                  unoptimized
                />
              </div>
            ) : (
              <span className="font-headline text-2xl font-bold tracking-tight text-foreground">
                {storeName}
              </span>
            )}
          </div>

          {/* Animated Construction Illustration */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative flex items-center justify-center w-44 h-28 rounded-2xl bg-gradient-to-br from-purple-600/10 via-indigo-500/10 to-amber-500/15 border border-purple-500/20 shadow-inner overflow-hidden">
              {/* Subtle pulsing aura */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-tr from-purple-500/10 via-transparent to-amber-500/10 animate-pulse"
              />

              <svg
                viewBox="0 0 180 110"
                className="relative z-10 w-40 h-24 overflow-visible"
                aria-hidden="true"
              >
                {/* Floating ambient sparks */}
                <circle cx="28" cy="26" r="3" className="fill-purple-500/70 animate-spark-float" />
                <circle
                  cx="152"
                  cy="24"
                  r="2.5"
                  className="fill-amber-500/80 animate-spark-float"
                  style={{ animationDelay: '0.8s' }}
                />
                <circle
                  cx="144"
                  cy="86"
                  r="2"
                  className="fill-indigo-500/70 animate-spark-float"
                  style={{ animationDelay: '1.4s' }}
                />

                {/* Large Primary Gear (Clockwise) */}
                <g className="animate-gear-cw text-purple-600 dark:text-purple-400">
                  <g transform="translate(72, 56)">
                    <path
                      fill="currentColor"
                      opacity="0.22"
                      d="M-5,-26 L5,-26 L7,-20 A21,21 0 0,1 13,-17 L18,-21 L24,-15 L20,-10 A21,21 0 0,1 23,-4 L29,-2 L29,8 L23,10 A21,21 0 0,1 20,16 L24,21 L18,27 L13,23 A21,21 0 0,1 7,26 L5,32 L-5,32 L-7,26 A21,21 0 0,1 -13,23 L-18,27 L-24,21 L-20,16 A21,21 0 0,1 -23,10 L-29,8 L-29,-2 L-23,-4 A21,21 0 0,1 -20,-10 L-24,-15 L-18,-21 L-13,-17 A21,21 0 0,1 -7,-20 Z"
                    />
                    <circle
                      cx="0"
                      cy="3"
                      r="17"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    />
                    <circle cx="0" cy="3" r="6" fill="currentColor" opacity="0.85" />
                  </g>
                </g>

                {/* Secondary Amber Gear (Counter-Clockwise) */}
                <g className="animate-gear-ccw text-amber-500 dark:text-amber-400">
                  <g transform="translate(114, 38)">
                    <path
                      fill="currentColor"
                      opacity="0.25"
                      d="M-3.5,-17 L3.5,-17 L4.8,-13 A14,14 0 0,1 9,-11 L12.5,-14 L17,-9.5 L14,-6 A14,14 0 0,1 16,-1.8 L20,-0.5 L20,6.5 L16,7.8 A14,14 0 0,1 14,12 L17,15.5 L12.5,20 L9,17 A14,14 0 0,1 4.8,19 L3.5,23 L-3.5,23 L-4.8,19 A14,14 0 0,1 -9,17 L-12.5,20 L-17,15.5 L-14,12 A14,14 0 0,1 -16,7.8 L-20,6.5 L-20,-0.5 L-16,-1.8 A14,14 0 0,1 -14,-6 L-17,-9.5 L-12.5,-14 L-9,-11 A14,14 0 0,1 -4.8,-13 Z"
                    />
                    <circle
                      cx="0"
                      cy="3"
                      r="11"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <circle cx="0" cy="3" r="4" fill="currentColor" opacity="0.9" />
                  </g>
                </g>

                {/* Small Blue Gear (Clockwise) */}
                <g className="animate-gear-cw text-blue-600 dark:text-blue-400" style={{ animationDuration: '6s' }}>
                  <g transform="translate(118, 76)">
                    <circle
                      cx="0"
                      cy="0"
                      r="10"
                      fill="currentColor"
                      fillOpacity="0.16"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                    <circle cx="0" cy="0" r="3.5" fill="currentColor" />
                  </g>
                </g>

                {/* Rocking Foreground Wrench */}
                <g className="animate-wrench-rock text-indigo-700 dark:text-indigo-300">
                  <g transform="translate(56, 36)">
                    <path
                      d="M36 10a10 10 0 0 1-13.2 9.5L9.5 32.8a3.2 3.2 0 0 1-4.5-4.5L18.3 15A10 10 0 0 1 28 2.2l-5.2 5.2 2.8 4.2 4.2 2.8L35 9.2A10 10 0 0 1 36 10Z"
                      fill="hsl(var(--card))"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                </g>
              </svg>
            </div>

            <Badge
              variant="outline"
              className="border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Cog className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: '4s' }} />
              Scheduled Maintenance
            </Badge>

            {/* Animated Striped Progress Bar */}
            <div className="w-48 h-2 rounded-full bg-muted overflow-hidden border border-border/60">
              <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-amber-500 animate-construction-bar" />
            </div>
          </div>

          {/* Title & Description */}
          <div className="space-y-3">
            <h1 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {title || 'Site Under Construction'}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-md mx-auto">
              {message || 'We are currently performing scheduled maintenance and upgrading our store. Please check back shortly!'}
            </p>
          </div>

          {/* Optional Estimated Time */}
          {estimatedTime && estimatedTime.trim() && (
            <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-50/70 dark:bg-purple-950/30 px-4 py-1.5 text-xs sm:text-sm font-medium text-purple-700 dark:text-purple-300">
              <Clock className="h-4 w-4 shrink-0" />
              <span>{estimatedTime}</span>
            </div>
          )}

          {/* Support Contact Details */}
          {(phone || email) && (
            <div className="pt-4 border-t border-border/70 space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Need Urgent Assistance?
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm">
                {phone && (
                  <a
                    href={`tel:${phone}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 hover:bg-secondary px-3 py-1.5 font-medium text-foreground transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    <span>{phone}</span>
                  </a>
                )}
                {email && (
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 hover:bg-secondary px-3 py-1.5 font-medium text-foreground transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    <span>{email}</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Subtle Admin Sign-In Link */}
          <div className="pt-2">
            <Link
              href="/sign-in?redirect=/admin"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary transition-colors"
            >
              <span>Admin Access</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
