"use client";

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { CaptchaWidget, useAuthSecuritySettings } from '@/components/auth/captcha-widget';
import { AuthStoreLogo } from '@/components/auth/auth-branding';
import { useToast } from '@/hooks/use-toast';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { db, doc, setDoc, getDoc } from '@/lib/db';
import {
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { getSafeRedirectPath } from '@/lib/security';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
});

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const { toast } = useToast();
  const securitySettings = useAuthSecuritySettings('login');

  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function verifyCaptchaIfRequired(): Promise<boolean> {
    if (!securitySettings.captchaActive) return true;
    if (!captchaToken) {
      toast({
        variant: 'destructive',
        title: 'Verification Required',
        description: 'Please complete the security captcha check before signing in.',
      });
      return false;
    }
    const res = await fetch('/api/auth/verify-captcha', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: captchaToken, mode: 'login' }),
    });
    const data = await res.json().catch(() => ({ verified: false }));
    if (!res.ok || !data?.verified) {
      setCaptchaResetSignal((n) => n + 1);
      toast({
        variant: 'destructive',
        title: 'Captcha Failed',
        description: data?.error || 'Security verification failed. Please try again.',
      });
      return false;
    }
    return true;
  }

  async function handleSendPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = forgotEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please provide a valid email address.',
      });
      return;
    }

    setIsSendingReset(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json().catch(() => null);

      if (data?.handledBy === 'client') {
        try {
          await sendPasswordResetEmail(auth, cleanEmail);
        } catch (clientErr) {
          console.warn('Client password reset fallback error:', clientErr);
        }
      }

      setResetSuccess(true);
      toast({
        title: 'Reset Link Dispatched',
        description: `If an account exists with ${cleanEmail}, instructions have been sent.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not send reset link. Please try again later.',
      });
    } finally {
      setIsSendingReset(false);
    }
  }

  async function resolveTargetUrl(defaultUrl: string) {
    if (redirectParam) return getSafeRedirectPath(redirectParam, defaultUrl);
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        const role = data.role?.toLowerCase();
        if (['admin', 'manager', 'staff'].includes(role)) {
          return '/admin';
        }
      }
    } catch {}
    return defaultUrl;
  }

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    try {
      const captchaOk = await verifyCaptchaIfRequired();
      if (!captchaOk) {
        setIsLoading(false);
        return;
      }

      const userCredential = await signInWithEmailAndPassword(auth, values.email, values.password);
      const idToken = await userCredential.user.getIdToken();

      const response = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (response.ok) {
        toast({
          title: 'Login Successful',
          description: 'Welcome back!',
        });
        const target = await resolveTargetUrl('/account');
        router.push(target);
        router.refresh();
        return;
      } else {
        await auth.signOut();
        throw new Error('Failed to create session');
      }
    } catch (error: any) {
      console.error('Sign-in error details:', error?.code, error?.message, error);
      setCaptchaResetSignal((n) => n + 1);
      let description = 'An unexpected error occurred. Please try again.';
      if (error instanceof FirebaseError || error?.code) {
        switch (error.code) {
          case 'auth/user-not-found':
          case 'auth/wrong-password':
          case 'auth/invalid-credential':
            description = 'Invalid email or password. Please try again.';
            break;
          case 'auth/invalid-email':
            description = 'Please enter a valid email address.';
            break;
          case 'auth/unauthorized-domain':
            description = 'Domain not authorized in Firebase Console.';
            break;
          case 'auth/too-many-requests':
            description = 'Access temporarily disabled due to many failed login attempts.';
            break;
          case 'auth/network-request-failed':
            description = 'Network connection to authentication service failed.';
            break;
          default:
            description = error?.message || 'Login failed. Please try again later.';
            break;
        }
      } else if (error instanceof Error && error.message === 'Failed to create session') {
        description = 'Session creation failed. Please try again.';
      }
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description,
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setIsLoading(true);
    try {
      const captchaOk = await verifyCaptchaIfRequired();
      if (!captchaOk) {
        setIsLoading(false);
        return;
      }

      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      const idToken = await user.getIdToken();
      const response = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (response.ok) {
        let userRole = 'Customer';
        try {
          const meRes = await fetch('/api/auth/me');
          if (meRes.ok) {
            const meData = await meRes.json();
            userRole = String(meData?.role || 'Customer');
          }
        } catch {}

        const isStaffOrAdmin = ['admin', 'manager', 'staff'].includes(userRole.toLowerCase());
        if (!isStaffOrAdmin) {
          const customerRef = doc(db, 'customers', user.uid);
          const customerSnap = await getDoc(customerRef);

          if (!customerSnap.exists()) {
            await setDoc(customerRef, {
              uid: user.uid,
              name: user.displayName || 'Google User',
              email: user.email || '',
              role: 'Customer',
              status: 'Active',
              avatar: user.photoURL || `https://placehold.co/100x100.png?text=${(user.displayName || 'U').charAt(0)}`,
              lastLogin: new Date().toISOString(),
              registeredDate: new Date().toISOString(),
              points: 0,
            });
          } else {
            await setDoc(customerRef, { lastLogin: new Date().toISOString() }, { merge: true });
          }
        }

        toast({
          title: 'Login Successful',
          description: isStaffOrAdmin ? 'Welcome back to Administration!' : 'Welcome back!',
        });
        const target = isStaffOrAdmin
          ? (redirectParam ? getSafeRedirectPath(redirectParam, '/admin') : '/admin')
          : await resolveTargetUrl('/account');
        router.push(target);
        router.refresh();
      }
    } catch (error) {
      setCaptchaResetSignal((n) => n + 1);
      let description = 'An unexpected error occurred. Please try again.';
      if (error instanceof FirebaseError) {
        switch (error.code) {
          case 'auth/popup-closed-by-user':
            description = 'Sign-in cancelled. Please try again.';
            break;
          case 'auth/popup-blocked':
            description = 'Pop-up was blocked. Please enable pop-ups and try again.';
            break;
          default:
            description = 'Google sign-in failed. Please try again.';
            break;
        }
      }
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description,
      });
    } finally {
      setIsLoading(false);
    }
  }

  const signUpHref = redirectParam
    ? `/sign-up?redirect=${encodeURIComponent(redirectParam)}`
    : '/sign-up';

  return (
    <>
      <Card className="rounded-2xl border border-border bg-card shadow-lg overflow-hidden">
        <CardHeader className="text-center bg-muted/40 border-b border-border px-6 py-6">
          <AuthStoreLogo />
          <CardTitle className="font-headline text-2xl font-bold text-foreground">
            Welcome Back
          </CardTitle>
          <CardDescription>Sign in to manage orders, downloads, and wishlist</CardDescription>
        </CardHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="p-6 space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold">Email</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          className="h-10 pl-9 rounded-xl bg-background"
                          {...field}
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel className="text-xs font-bold">Password</FormLabel>
                      <button
                        type="button"
                        onClick={() => {
                          const currentEmail = form.getValues('email');
                          if (currentEmail) setForgotEmail(currentEmail);
                          setResetSuccess(false);
                          setIsForgotOpen(true);
                        }}
                        className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <FormControl>
                      <div className="relative">
                        <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Enter your password"
                          className="h-10 pl-9 pr-10 rounded-xl bg-background"
                          {...field}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <CaptchaWidget
                settings={securitySettings}
                mode="login"
                onTokenChange={setCaptchaToken}
                resetSignal={captchaResetSignal}
              />
            </CardContent>

            <CardFooter className="px-6 pb-4 pt-0 flex flex-col gap-3">
              <Button type="submit" className="w-full h-11 rounded-xl font-bold" disabled={isLoading}>
                {isLoading && <LoadingSpinner size="sm" className="mr-2" />}
                Sign In
              </Button>
            </CardFooter>
          </form>

          <CardContent className="px-6 pb-6 pt-0 space-y-4">
            {securitySettings.googleLoginEnabled && (
              <>
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2.5 text-muted-foreground font-medium">Or continue with</span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-10 rounded-xl font-semibold"
                  onClick={handleGoogleSignIn}
                  disabled={isLoading}
                >
                  <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  Sign in with Google
                </Button>
              </>
            )}

            <p className="text-center text-sm text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href={signUpHref} className="font-semibold text-primary hover:underline">
                Sign Up
              </Link>
            </p>
          </CardContent>
        </Form>
      </Card>

      <Dialog open={isForgotOpen} onOpenChange={setIsForgotOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reset Your Password</DialogTitle>
            <DialogDescription>
              Enter your account&apos;s registered email address and we&apos;ll send you instructions to reset your password.
            </DialogDescription>
          </DialogHeader>

          {resetSuccess ? (
            <div className="space-y-4 py-2">
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm space-y-1">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">Check Your Inbox</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  A password reset email has been dispatched to <strong>{forgotEmail}</strong>.
                </p>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => {
                    setIsForgotOpen(false);
                    setResetSuccess(false);
                  }}
                  className="w-full rounded-xl"
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleSendPasswordReset} className="space-y-4 py-2">
              <div className="space-y-2">
                <label htmlFor="reset-email" className="text-xs font-semibold text-foreground/80">
                  Email Address
                </label>
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="you@example.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="rounded-xl h-10"
                  required
                />
              </div>

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsForgotOpen(false)}
                  disabled={isSendingReset}
                  className="rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSendingReset || !forgotEmail}
                  className="rounded-xl"
                >
                  {isSendingReset && <LoadingSpinner size="sm" className="mr-2" />}
                  Send Reset Link
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md mx-auto my-8 rounded-2xl">
          <CardContent className="flex items-center justify-center p-12">
            <LoadingSpinner size="lg" label="Loading sign in..." />
          </CardContent>
        </Card>
      }
    >
      <SignInForm />
    </Suspense>
  );
}
