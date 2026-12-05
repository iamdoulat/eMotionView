import 'server-only';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { auth } from '@/lib/firebase-admin';
import { findMany, findOne, getMongoDb } from '@/lib/mongodb';
import {
  ALL_PERMISSION_IDS,
  getDefaultPermissionsForRole,
  normalizePermissionIds,
  normalizeStaffRole,
} from '@/lib/staff-permissions';

export type AuthenticatedUser = {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  role?: string;
  permissions?: string[];
};

const ADMIN_ROLES = new Set(['admin', 'manager', 'staff', 'Admin', 'Manager', 'Staff']);

export function getBootstrapAdminEmails(): Set<string> {
  const raw = process.env.BOOTSTRAP_ADMIN_EMAILS || 'mddoulat@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Idempotently migrates legacy Admin/Manager/Staff docs from `users` into the dedicated `staffs` collection.
 */
export async function syncLegacyStaffsToCollection(): Promise<void> {
  try {
    const db = await getMongoDb();
    const legacyStaffs = await db
      .collection('users')
      .find({
        role: { $in: ['Admin', 'Manager', 'Staff', 'admin', 'manager', 'staff'] },
      })
      .toArray();

    for (const raw of legacyStaffs) {
      const doc = { ...(raw as Record<string, any>) };
      const key = String(doc.uid || doc._id || '').trim();
      const emailLower = typeof doc.email === 'string' ? doc.email.trim().toLowerCase() : '';
      if (!key && !emailLower) continue;

      const existing = await db.collection('staffs').findOne(
        key && emailLower
          ? { $or: [{ _id: key as any }, { uid: key }, { email: doc.email }, { email: emailLower }] }
          : key
          ? { $or: [{ _id: key as any }, { uid: key }] }
          : { $or: [{ email: doc.email }, { email: emailLower }] }
      );

      if (!existing) {
        const targetId = doc._id || doc.uid || `staff_${Date.now()}`;
        const toInsert = { ...doc, _id: targetId };
        await db.collection('staffs').updateOne(
          { _id: targetId as any },
          { $setOnInsert: toInsert },
          { upsert: true }
        );
      }

      // Clean migrated staff record from legacy users collection once present in staffs
      await db.collection('users').deleteOne({ _id: raw._id });
    }
  } catch (err) {
    console.warn('Could not sync legacy staff records to staffs collection:', err);
  }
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

    let staffDoc = await findOne('staffs', {
      $or: [
        { _id: decoded.uid },
        { uid: decoded.uid },
        ...emailFilter,
      ],
    } as any);

    if (!staffDoc) {
      const legacyStaffDoc = await findOne('users', {
        $or: [
          { _id: decoded.uid },
          { uid: decoded.uid },
          ...emailFilter,
        ],
      } as any);

      if (legacyStaffDoc && isAdminRole(legacyStaffDoc.role)) {
        try {
          const { updateOne, deleteOne } = await import('@/lib/mongodb');
          const { _id: legacyId, ...rest } = legacyStaffDoc as Record<string, any>;
          const targetId = decoded.uid || legacyId;
          await updateOne('staffs', { _id: targetId } as any, { ...rest, uid: decoded.uid }, true);
          await deleteOne('users', { _id: legacyId } as any);
          staffDoc = { ...rest, _id: targetId, uid: decoded.uid };
        } catch {
          staffDoc = legacyStaffDoc;
        }
      }
    }

    if (staffDoc && isAdminRole(staffDoc.role)) {
      if (staffDoc.status === 'Inactive') {
        return null;
      }
      if (!staffDoc.uid || staffDoc.uid !== decoded.uid) {
        try {
          const { updateOne } = await import('@/lib/mongodb');
          await updateOne('staffs', { _id: staffDoc._id }, { $set: { uid: decoded.uid } });
        } catch {}
      }
      const normalizedRole = normalizeStaffRole(staffDoc.role) || staffDoc.role;
      const permissions =
        normalizedRole === 'Admin'
          ? ALL_PERMISSION_IDS
          : Array.isArray(staffDoc.permissions)
          ? normalizePermissionIds(staffDoc.permissions)
          : getDefaultPermissionsForRole(normalizedRole);
      return {
        uid: decoded.uid,
        email: decoded.email,
        emailVerified: decoded.email_verified,
        role: normalizedRole,
        permissions,
      };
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
          permissions: ALL_PERMISSION_IDS,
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

/**
 * Returns UIDs, Mongo IDs, and lowercased emails of all Staff, Manager, and Admin accounts.
 * Used to strictly keep administration accounts separate from customer lists, carts, wishlists, and automations.
 */
export async function getStaffAndAdminIdentifiers(): Promise<{
  uids: Set<string>;
  emails: Set<string>;
}> {
  const uids = new Set<string>();
  const emails = getBootstrapAdminEmails();

  try {
    const db = await getMongoDb();
    const roleFilter = {
      role: {
        $in: ['Admin', 'Manager', 'Staff', 'admin', 'manager', 'staff'],
      },
    };
    const [staffCollectionDocs, legacyUserStaffDocs] = await Promise.all([
      db.collection('staffs').find(roleFilter, { projection: { _id: 1, uid: 1, email: 1 } }).toArray(),
      db.collection('users').find(roleFilter, { projection: { _id: 1, uid: 1, email: 1 } }).toArray(),
    ]);

    for (const s of [...staffCollectionDocs, ...legacyUserStaffDocs]) {
      if ((s as any)._id) uids.add(String((s as any)._id));
      if ((s as any).uid) uids.add(String((s as any).uid));
      if (typeof (s as any).email === 'string' && (s as any).email.trim()) {
        emails.add((s as any).email.trim().toLowerCase());
      }
    }
  } catch (err) {
    console.warn('Could not fetch staff/admin identifiers:', err);
  }

  return { uids, emails };
}

export async function isStaffOrAdminAccount(
  userId?: string | null,
  email?: string | null
): Promise<boolean> {
  const uid = String(userId || '').trim();
  const mail = String(email || '').trim().toLowerCase();
  if (!uid && !mail) return false;

  const { uids, emails } = await getStaffAndAdminIdentifiers();
  if (uid && uids.has(uid)) return true;
  if (mail && emails.has(mail)) return true;

  if (uid) {
    const [staffMatch, legacyMatch] = await Promise.all([
      findMany('staffs', { $or: [{ _id: uid }, { uid }] } as any, undefined, 1),
      findMany('users', { $or: [{ _id: uid }, { uid }] } as any, undefined, 1),
    ]);
    if (staffMatch[0] && isAdminRole(staffMatch[0].role)) return true;
    if (legacyMatch[0] && isAdminRole(legacyMatch[0].role)) return true;
  }

  return false;
}
