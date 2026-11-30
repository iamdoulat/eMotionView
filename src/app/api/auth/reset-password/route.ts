import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/firebase-admin';
import { enforceRateLimit } from '@/lib/rate-limit';
import { 
  getNotificationSettings, 
  sendSMTPEmail,
  getGeneralStoreSettings 
} from '@/lib/notifications';
import { 
  defaultNotificationTemplates, 
  renderTemplate, 
  wrapEmailInBrandedTemplate,
  getRootSiteUrl 
} from '@/lib/notification-templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, 'auth:reset-password', 5, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const rawEmail = body?.email;

    if (!rawEmail || typeof rawEmail !== 'string') {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    if (!auth || typeof auth.generatePasswordResetLink !== 'function') {
      return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 503 });
    }

    try {
      const notificationSettings = await getNotificationSettings();
      const isSmtpConfigured = !!(notificationSettings.smtp?.enabled && notificationSettings.smtp?.host && notificationSettings.smtp?.user);

      if (!isSmtpConfigured) {
        // If SMTP is not configured on the server, delegate email delivery to client Firebase Auth
        // to prevent generating conflicting action codes that invalidate each other.
        return NextResponse.json({
          success: true,
          handledBy: 'client',
          message: 'Delegated to Firebase Auth service.',
        });
      }

      const firebaseUser = await auth.getUserByEmail(email);
      const resetLink = await auth.generatePasswordResetLink(email);
      const generalSettings = await getGeneralStoreSettings();

      const storeName = generalSettings.storeName || notificationSettings.smtp?.fromName || 'eMotionView';
      const rootUrl = getRootSiteUrl();

      const templateVars: Record<string, string> = {
        customerName: firebaseUser.displayName || email.split('@')[0],
        customerEmail: email,
        customerPhone: firebaseUser.phoneNumber || '',
        resetUrl: resetLink,
        expiryTime: '1 hour',
        storeName,
        storePhone: generalSettings.phone || '',
        storeEmail: generalSettings.email || notificationSettings.smtp?.fromEmail || '',
        rootUrl,
        accountUrl: `${rootUrl}/account`,
        year: String(new Date().getFullYear()),
      };

      const tmpl = notificationSettings.templates?.passwordReset || defaultNotificationTemplates.passwordReset;
      const subject = renderTemplate(tmpl.email.subject, templateVars);
      const emailBody = renderTemplate(tmpl.email.body, templateVars);
      const emailHtml = wrapEmailInBrandedTemplate(subject, emailBody, templateVars);

      const sendResult = await sendSMTPEmail(notificationSettings.smtp, email, subject, emailHtml);
      if (!sendResult.success) {
        console.warn('[PasswordReset] SMTP dispatch failed, fallback to client:', sendResult.message);
        return NextResponse.json({
          success: true,
          handledBy: 'client',
          message: 'SMTP dispatch failed, falling back to client.',
        });
      }

      return NextResponse.json({
        success: true,
        handledBy: 'smtp',
        message: 'Password reset link sent successfully via store SMTP.',
      });
    } catch (userErr: any) {
      if (userErr?.code === 'auth/user-not-found') {
        console.info(`[PasswordReset] Requested for non-existent email: ${email}`);
      } else {
        console.error('[PasswordReset] Error processing reset:', userErr);
      }
      return NextResponse.json({
        success: true,
        handledBy: 'none',
        message: 'If an account exists with this email, a password reset link has been sent.',
      });
    }
  } catch (err: any) {
    console.error('Password reset handler error:', err);
    return NextResponse.json({ error: 'Failed to process password reset request.' }, { status: 500 });
  }
}
