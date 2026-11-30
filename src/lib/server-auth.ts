import 'server-only';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { auth } from '@/lib/firebase-admin';
import { findOne } from '@/lib/mongodb';

export type AuthenticatedUser = {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  role?: string;
};

const ADMIN_ROLES = new Set(['admin', 'manager', 'staff', 'Admin', 'Manager', 'Staff']);

function getBootstrapAdminEmails(): Set<string> {
  const raw = process.env.BOOTSTRAP_ADMIN_EMAILS || 'mddoulat@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function getAuthenticatedUser(req?: NextRequest): Promise<AuthenticatedUser | null> {
  try {
    if (!auth) {
      return null;
    }

    let decoded: { uid: string; email?: string; email_verified?: boolean } | null = null;

    const authHeader = req?.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token && typeof auth.verifyIdToken === 'function') {
        try {
          // Check revocation strictly when possible
          decoded = await auth.verifyIdToken(token, true);
        } catch {
          decoded = null;
        }
      }
    }

    if (!decoded) {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get('session')?.value;
      if (!sessionCookie) return null;
      if (typeof auth.verifySessionCookie === 'function') {
        try {
          // Enforce revocation checking without fail-open fallback
          decoded = await auth.verifySessionCookie(sessionCookie, true);
        } catch {
          decoded = null;
        }
      }
    }

    if (!decoded?.uid) return null;

    const emailFilter =
      decoded.email
        ? [
            { email: decoded.email },
            { email: decoded.email.toLowerCase() },
            { email: { $regex: new RegExp(`^${decoded.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } },
          ]
        : [];

    const staffDoc = await findOne('users', {
      $or: [
        { _id: decoded.uid },
        { uid: decoded.uid },
        ...emailFilter,
      ],
    } as any);

    if (staffDoc) {
      if (staffDoc.status === 'Inactive') {
        return null;
      }
      if (staffDoc.role) {
        if (!staffDoc.uid || staffDoc.uid !== decoded.uid) {
          try {
            const { updateOne } = await import('@/lib/mongodb');
            await updateOne('users', { _id: staffDoc._id }, { $set: { uid: decoded.uid } });
          } catch {}
        }
        return {
          uid: decoded.uid,
          email: decoded.email,
          emailVerified: decoded.email_verified,
          role: staffDoc.role,
        };
      }
    }

    // Bootstrap admin fallback from server env allowlist or default owner
    if (decoded.email) {
      const bootstrapAdmins = getBootstrapAdminEmails();
      if (bootstrapAdmins.has(decoded.email.toLowerCase())) {
        return {
          uid: decoded.uid,
          email: decoded.email,
          emailVerified: decoded.email_verified,
          role: 'Admin',
        };
      }
    }

    const customerDoc = await findOne('customers', {
      $or: [
        { _id: decoded.uid },
        { uid: decoded.uid },
        ...emailFilter,
      ],
    } as any);

    if (customerDoc?.status === 'Inactive') {
      return null;
    }

    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
      role: 'Customer',
    };
  } catch {
    return null;
  }
}

export async function requireAdmin(req?: NextRequest): Promise<AuthenticatedUser | null> {
  const user = await getAuthenticatedUser(req);
  if (!user || !user.role || !isAdminRole(user.role)) {
    return null;
  }
  return user;
}

export function isAdminRole(role?: string): boolean {
  if (!role) return false;
  return ADMIN_ROLES.has(role) || ADMIN_ROLES.has(role.toLowerCase());
}
