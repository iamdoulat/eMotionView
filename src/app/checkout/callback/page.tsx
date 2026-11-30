"use client";

import { useEffect, useRef, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getAuthHeaders } from '@/lib/db';
import { useAuth } from '@/hooks/use-auth';
import { useCart } from '@/hooks/use-cart';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';

function BkashCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoading: authLoading } = useAuth();
  const { clearCart } = useCart();
  const processedRef = useRef(false);

  const [status, setStatus] = useState<'processing' | 'success' | 'failed'>('processing');
  const [message, setMessage] = useState('Processing your payment...');

  useEffect(() => {
    if (authLoading || processedRef.current) return;
    processedRef.current = true;

    const processPayment = async () => {
      try {
        const paymentID = searchParams.get('paymentID');
        const paymentStatus = searchParams.get('status');

        if (!paymentID) {
          setStatus('failed');
          setMessage('Invalid payment response. Missing payment ID.');
          return;
        }

        if (paymentStatus === 'cancel' || paymentStatus === 'failure') {
          setStatus('failed');
          setMessage('Payment was cancelled or failed. Please try again.');
          return;
        }

        const headers = await getAuthHeaders();
        const executeResponse = await fetch('/api/bkash/execute-payment', {
          method: 'POST',
          headers,
          body: JSON.stringify({ paymentID }),
        });

        const result = await executeResponse.json();
        if (!executeResponse.ok || !result.success || !result.orderId) {
          setStatus('failed');
          setMessage(result?.error || 'Payment execution failed. Please contact support.');
          return;
        }

        sessionStorage.removeItem('pendingOrder');
        clearCart();

        setStatus('success');
        setMessage('Payment successful! Redirecting...');

        setTimeout(() => {
          router.push(`/checkout/thank-you?orderId=${result.orderId}`);
        }, 1200);
      } catch (error) {
        console.error('Payment processing error:', error);
        setStatus('failed');
        setMessage('An error occurred while processing your payment. Please contact support.');
      }
    };

    processPayment();
  }, [authLoading, searchParams, router, clearCart]);

  return (
    <div className="container mx-auto px-4 py-16 flex justify-center items-center min-h-[60vh]">
      <Card className="max-w-md w-full">
        <CardHeader>
          <CardTitle className="text-center">
            {status === 'processing' && 'Processing Payment'}
            {status === 'success' && 'Payment Successful!'}
            {status === 'failed' && 'Payment Failed'}
          </CardTitle>
          <CardDescription className="text-center">{message}</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center py-8">
          {status === 'processing' && <Loader2 className="h-12 w-12 animate-spin text-primary" />}
          {status === 'success' && <div className="text-6xl text-green-500">✓</div>}
          {status === 'failed' && <div className="text-6xl text-destructive">✗</div>}
        </CardContent>
      </Card>
    </div>
  );
}

export default function BkashCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-16 flex justify-center items-center min-h-[60vh]">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      }
    >
      <BkashCallbackContent />
    </Suspense>
  );
}
