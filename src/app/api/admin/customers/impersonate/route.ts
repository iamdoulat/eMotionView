import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/firebase-admin';
import { getMongoDb } from '@/lib/mongodb';
import {
  ADMIN_IMPERSONATION_COOKIE,
  signImpersonationPayload,
} from '@/lib/impersonation';
import {
  getBootstrapAdminEmails,
  getStaffAndAdminIdentifiers,
  isAdminRole,
  requireAdmin,
} from '@/lib/server-auth';
import { canAccessAdminPath } from '@/lib/staff-permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  if (!canAccessAdminPath(admin.role, admin.permissions, '/admin/customers')) {
    return NextResponse.json(
      { error: 'Forbidden: Customer management permission required to impersonate.' },
      { status: 403 }
    );
  }

  if (!auth || typeof auth.createCustomToken !== 'function') {
    return NextResponse.json(
      { error: 'Firebase Admin Auth is not configured on the server.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const rawId = String(body?.uid || body?.customerId || '').trim();
    const email = String(body?.email || '').trim();
    const emailLower = email.toLowerCase();
    const name = String(body?.name || '').trim();

    if (!rawId && !email) {
      return NextResponse.json(
        { error: 'Customer UID or email is required to impersonate.' },
        { status: 400 }
      );
    }

    const db = await getMongoDb();
    const staffIds = await getStaffAndAdminIdentifiers();
    const bootstrapAdmins = getBootstrapAdminEmails();

    if (
      (rawId && staffIds.uids.has(rawId)) ||
      (emailLower && (staffIds.emails.has(emailLower) || bootstrapAdmins.has(emailLower)))
    ) {
      return NextResponse.json(
        { error: 'Staff and Admin accounts cannot be impersonated.' },
        { status: 403 }
      );
    }

    // Resolve or provision a Firebase Auth user cleanly without needing a password
    let targetUid = rawId && rawId.length <= 128 && !rawId.startsWith('order_cust_') ? rawId : '';

    if (email) {
      try {
        const fbByEmail = await auth.getUserByEmail(email);
        if (staffIds.uids.has(fbByEmail.uid)) {
          return NextResponse.json(
            { error: 'Staff and Admin accounts cannot be impersonated.' },
            { status: 403 }
          );
        }
        targetUid = fbByEmail.uid;
      } catch {
        // Fallback: try looking up by UID or creating Firebase Auth record for passwordless POS/order customer
        if (targetUid) {
          try {
            const fbByUid = await auth.getUser(targetUid);
            targetUid = fbByUid.uid;
          } catch {
            try {
              const created = await auth.createUser({
                uid: targetUid,
                email,
                displayName: name || undefined,
                emailVerified: true,
              });
              targetUid = created.uid;
            } catch {
              // Keep targetUid if email-less fallback applies below
            }
          }
        } else {
          try {
            const created = await auth.createUser({
              email,
              displayName: name || undefined,
              emailVerified: true,
            });
            targetUid = created.uid;
          } catch {
            // Fall through if unable to create
          }
        }
      }
    } else if (targetUid) {
      try {
        await auth.getUser(targetUid);
      } catch {
        try {
          await auth.createUser({
            uid: targetUid,
            displayName: name || undefined,
          });
        } catch {
          // createCustomToken can still mint for valid uids
        }
      }
    }

    if (!targetUid) {
      return NextResponse.json(
        { error: 'Unable to resolve a valid customer authentication UID.' },
        { status: 400 }
      );
    }

    // Final role check against users collection for the resolved Firebase UID
    const targetUserDoc = await db.collection('users').findOne({
      $or: [{ _id: targetUid as any }, { uid: targetUid }],
    });
    if (isAdminRole(targetUserDoc?.role) || staffIds.uids.has(targetUid)) {
      return NextResponse.json(
        { error: 'Staff and Admin accounts cannot be impersonated.' },
        { status: 403 }
      );
    }

    const customToken = await auth.createCustomToken(targetUid, {
      impersonated: true,
      impersonatedBy: admin.email || admin.uid,
    });

    const signedImpersonationCookie = signImpersonationPayload({
      adminUid: admin.uid,
      adminEmail: admin.email || '',
      targetUid,
      targetName: name || email || targetUid,
      exp: Date.now() + 2 * 60 * 60 * 1000, // 2 hours
    });

    (await cookies()).set(ADMIN_IMPERSONATION_COOKIE, signedImpersonationCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 2 * 60 * 60,
      path: '/',
    });

    // Audit log
    await db
      .collection('customer_impersonation_logs')
      .insertOne({
        action: 'enter',
        adminUid: admin.uid,
        adminEmail: admin.email || '',
        targetUid,
        targetEmail: email || '',
        targetName: name || '',
        createdAt: new Date().toISOString(),
      })
      .catch(() => {});

    return NextResponse.json({
      success: true,
      customToken,
      uid: targetUid,
    });
  } catch (error: any) {
    console.error('Customer impersonation error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to impersonate customer.' },
      { status: 500 }
    );
  }
}
