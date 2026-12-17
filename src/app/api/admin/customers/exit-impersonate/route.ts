import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/firebase-admin';
import { getMongoDb } from '@/lib/mongodb';
import {
  ADMIN_IMPERSONATION_COOKIE,
  verifyImpersonationToken,
} from '@/lib/impersonation';
import {
  getAuthenticatedUser,
  getBootstrapAdminEmails,
  getStaffAndAdminIdentifiers,
  isAdminRole,
} from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ active: false });
    }

    const cookieStore = await cookies();
    const raw = cookieStore.get(ADMIN_IMPERSONATION_COOKIE)?.value;
    const payload = verifyImpersonationToken(raw);
    if (!payload) {
      return NextResponse.json({ active: false });
    }

    // Show exit button only when signed in as non-admin (the impersonated customer session)
    if (isAdminRole(user.role)) {
      return NextResponse.json({ active: false });
    }

    return NextResponse.json({
      active: true,
      adminEmail: payload.adminEmail,
      targetUid: payload.targetUid,
      targetName: payload.targetName,
    });
  } catch {
    return NextResponse.json({ active: false });
  }
}

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(ADMIN_IMPERSONATION_COOKIE)?.value;
    const payload = verifyImpersonationToken(raw);
    if (!payload) {
      return NextResponse.json(
        { error: 'No active admin impersonation session found.' },
        { status: 401 }
      );
    }

    if (!auth || typeof auth.createCustomToken !== 'function') {
      return NextResponse.json(
        { error: 'Firebase Admin Auth is not configured.' },
        { status: 503 }
      );
    }

    // Verify original admin UID is still authorized
    const db = await getMongoDb();
    const staffIds = await getStaffAndAdminIdentifiers();
    const bootstrapAdmins = getBootstrapAdminEmails();
    const emailLower = String(payload.adminEmail || '').trim().toLowerCase();

    const staffDoc = await db.collection('staffs').findOne({
      $or: [
        { _id: payload.adminUid as any },
        { uid: payload.adminUid },
        ...(emailLower ? [{ email: payload.adminEmail }, { email: emailLower }] : []),
      ],
    });

    const isAuthorizedAdmin =
      staffIds.uids.has(payload.adminUid) ||
      (emailLower && (staffIds.emails.has(emailLower) || bootstrapAdmins.has(emailLower))) ||
      isAdminRole(staffDoc?.role);

    if (!isAuthorizedAdmin || staffDoc?.status === 'Suspended' || staffDoc?.status === 'Inactive') {
      cookieStore.delete(ADMIN_IMPERSONATION_COOKIE);
      return NextResponse.json(
        { error: 'Original admin account is no longer active.' },
        { status: 403 }
      );
    }

    const customToken = await auth.createCustomToken(payload.adminUid);
    cookieStore.delete(ADMIN_IMPERSONATION_COOKIE);

    await db
      .collection('customer_impersonation_logs')
      .insertOne({
        action: 'exit',
        adminUid: payload.adminUid,
        adminEmail: payload.adminEmail,
        targetUid: payload.targetUid,
        targetName: payload.targetName,
        createdAt: new Date().toISOString(),
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      customToken,
      adminEmail: payload.adminEmail,
    });
  } catch (error: any) {
    console.error('Exit impersonation error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to restore admin session.' },
      { status: 500 }
    );
  }
}
