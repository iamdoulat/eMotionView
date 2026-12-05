"use client";

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { CaptchaWidget, useAuthSecuritySettings } from '@/components/auth/captcha-widget';
import { AuthStoreLogo, useAuthBranding } from '@/components/auth/auth-branding';
import { useToast } from '@/hooks/use-toast';
import { Eye, EyeOff, Lock, Mail, User as UserIcon } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { db, doc, setDoc, getDoc } from '@/lib/db';
import { createUserWithEmailAndPassword, updateProfile, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { getSafeRedirectPath } from '@/lib/security';

const formSchema = z.object({
  name: z.string().min(1, { message: 'Name is required.' }).max(100),
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z
    .string()
    .min(8, { message: 'Password must be at least 8 characters.' })
    .regex(/[A-Za-z]/, { message: 'Password must include at least one letter.' })
    .regex(/[0-9]/, { message: 'Password must include at least one number.' }),
});

function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const { toast } = useToast();
  const securitySettings = useAuthSecuritySettings('register');
  const { storeName } = useAuthBranding();

  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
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
        description: 'Please complete the security captcha check before creating your account.',
      });
      return false;
    }
    const res = await fetch('/api/auth/verify-captcha', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: captchaToken, mode: 'register' }),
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

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    try {
      const captchaOk = await verifyCaptchaIfRequired();
      if (!captchaOk) {
        setIsLoading(false);
        return;
      }

      const userCredential = await createUserWithEmailAndPassword(auth, values.email, values.password);
      const user = userCredential.user;

      await updateProfile(user, { displayName: values.name });

      await setDoc(doc(db, 'customers', user.uid), {
        uid: user.uid,
        name: values.name,
        email: values.email,
        role: 'Customer',
        status: 'Active',
        avatar: `https://placehold.co/100x100.png?text=${values.name.charAt(0)}`,
        lastLogin: new Date().toISOString(),
        registeredDate: new Date().toISOString(),
        points: 0,
      });

      const idToken = await user.getIdToken();
      await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      toast({
        title: 'Account Created',
        description: 'Welcome! You have been successfully signed up.',
      });
      const target = redirectParam ? getSafeRedirectPath(redirectParam, '/account') : '/account';
      router.push(target);
      router.refresh();
    } catch (error) {
      setCaptchaResetSignal((n) => n + 1);
      let description = 'An unexpected error occurred. Please try again.';
      if (error instanceof FirebaseError) {
        switch (error.code) {
          case 'auth/email-already-in-use':
            description = 'This email is already associated with an account.';
            break;
          case 'auth/invalid-email':
            description = 'Please enter a valid email address.';
            break;
          case 'auth/weak-password':
            description = 'The password is too weak. Please use at least 8 characters.';
            break;
          default:
            description = 'Sign-up failed. Please try again later.';
            break;
        }
      }
      toast({
        variant: 'destructive',
        title: 'Sign-up Failed',
        description,
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSignUp() {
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
      await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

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

          toast({
            title: 'Account Created',
            description: 'Welcome! You have been successfully signed up with Google.',
          });
        } else {
          await setDoc(customerRef, { lastLogin: new Date().toISOString() }, { merge: true });
          toast({
            title: 'Welcome Back',
            description: 'You have been successfully signed in with Google.',
          });
        }
      } else {
        toast({
          title: 'Welcome Back',
          description: 'Signed in as Administration.',
        });
      }

      const defaultDest = isStaffOrAdmin ? '/admin' : '/account';
      const target = redirectParam ? getSafeRedirectPath(redirectParam, defaultDest) : defaultDest;
      router.push(target);
      router.refresh();
    } catch (error) {
      setCaptchaResetSignal((n) => n + 1);
      let description = 'An unexpected error occurred. Please try again.';
      if (error instanceof FirebaseError) {
        switch (error.code) {
          case 'auth/popup-closed-by-user':
            description = 'Sign-up cancelled. Please try again.';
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
        title: 'Sign-up Failed',
        description,
      });
    } finally {
      setIsLoading(false);
    }
  }

  const signInHref = redirectParam
    ? `/sign-in?redirect=${encodeURIComponent(redirectParam)}`
    : '/sign-in';

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-lg overflow-hidden">
      <CardHeader className="text-center bg-muted/40 border-b border-border px-6 py-6">
        <AuthStoreLogo />
        <CardTitle className="font-headline text-2xl font-bold text-foreground">
          Create an Account
        </CardTitle>
        <CardDescription>Join {storeName} for faster checkout, downloads &amp; rewards</CardDescription>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-6 space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold">Full Name</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <UserIcon className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        type="text"
                        placeholder="Your Full Name"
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
                  <FormLabel className="text-xs font-bold">Password</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="At least 8 chars (letters & numbers)"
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
              mode="register"
              onTokenChange={setCaptchaToken}
              resetSignal={captchaResetSignal}
            />
          </CardContent>

          <CardFooter className="px-6 pb-4 pt-0 flex flex-col gap-3">
            <Button type="submit" className="w-full h-11 rounded-xl font-bold" disabled={isLoading}>
              {isLoading && <LoadingSpinner size="sm" className="mr-2" />}
              Create Account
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
                onClick={handleGoogleSignUp}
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
                Sign up with Google
              </Button>
            </>
          )}

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href={signInHref} className="font-semibold text-primary hover:underline">
              Sign In
            </Link>
          </p>
        </CardContent>
      </Form>
    </Card>
  );
}

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md mx-auto my-8 rounded-2xl">
          <CardContent className="flex items-center justify-center p-12">
            <LoadingSpinner size="lg" label="Loading sign up..." />
          </CardContent>
        </Card>
      }
    >
      <SignUpForm />
    </Suspense>
  );
}
