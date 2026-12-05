import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import {
  getBootstrapAdminEmails,
  requireAdmin,
  syncLegacyStaffsToCollection,
} from '@/lib/server-auth';
import {
  ALL_PERMISSION_IDS,
  getDefaultDepartmentForRole,
  getDefaultPermissionsForRole,
  hasStaffPermission,
  normalizePermissionIds,
  normalizeStaffRole,
} from '@/lib/staff-permissions';

export const dynamic = 'force-dynamic';

const ALLOWED_STAFF_ROLES = new Set(['Admin', 'Manager', 'Staff']);

const SEED_DEMO_STAFF_EMAILS = new Set([
  'admin@example.com',
  'manager@example.com',
  'support@example.com',
]);

function isSeedDemoStaff(id: string, emailLower: string, doc?: Record<string, any>): boolean {
  if (doc?.isSeedDemo === true || doc?.isDemo === true) return true;
  if (id && (id.endsWith('_seed_uid') || id.startsWith('staff_seed_'))) return true;
  if (emailLower && SEED_DEMO_STAFF_EMAILS.has(emailLower)) return true;
  return false;
}

async function lookupFirebaseUsers(): Promise<{
  byEmail: Map<string, any>;
  byUid: Map<string, any>;
}> {
  const byEmail = new Map<string, any>();
  const byUid = new Map<string, any>();
  try {
    const { auth } = await import('@/lib/firebase-admin');
    if (auth && typeof auth.listUsers === 'function') {
      const res = await auth.listUsers(1000);
      for (const u of res.users || []) {
        if (u.uid) byUid.set(u.uid, u);
        if (u.email) byEmail.set(u.email.toLowerCase(), u);
      }
    }
  } catch {
    // Ignore if Firebase Admin credentials are unavailable
  }
  return { byEmail, byUid };
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || !hasStaffPermission(admin.role, admin.permissions, 'manage_staffs')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const db = await getMongoDb();

    // 1. Migrate legacy Admin/Manager/Staff docs out of `users` into dedicated `staffs` collection
    await syncLegacyStaffsToCollection();

    // 2. Purge any non-staff (`Customer`) or seeded demo records from `staffs`
    await db.collection('staffs').deleteMany({
      $or: [
        { role: { $in: ['Customer', 'customer'] } },
        { uid: { $regex: '_seed_uid$' } },
        { id: { $regex: '_seed_uid$' } },
        { isSeedDemo: true },
        { email: { $in: Array.from(SEED_DEMO_STAFF_EMAILS) } },
      ],
    });

    const [{ byEmail, byUid }, existingDocs] = await Promise.all([
      lookupFirebaseUsers(),
      db.collection('staffs').find({}).toArray(),
    ]);

    // 3. Ensure bootstrap/signed-in Admin accounts exist cleanly in `staffs` with real data
    const bootstrapEmails = getBootstrapAdminEmails();
    if (admin.email) {
      bootstrapEmails.add(admin.email.toLowerCase());
    }

    const existingEmails = new Set(
      existingDocs
        .map((d: any) => String(d.email || '').trim().toLowerCase())
        .filter(Boolean)
    );

    for (const emailLower of bootstrapEmails) {
      if (SEED_DEMO_STAFF_EMAILS.has(emailLower)) continue;
      if (!existingEmails.has(emailLower)) {
        const fbUser = byEmail.get(emailLower);
        const uid = fbUser?.uid || (admin.email?.toLowerCase() === emailLower ? admin.uid : `staff_admin_${Buffer.from(emailLower).toString('hex').slice(0, 12)}`);
        const displayName =
          fbUser?.displayName ||
          emailLower
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase()) ||
          'Store Admin';
        const nowIso = new Date().toISOString();
        const adminDoc = {
          _id: uid,
          uid,
          name: displayName,
          email: fbUser?.email || emailLower,
          mobileNumber: fbUser?.phoneNumber || '',
          avatar: fbUser?.photoURL || '',
          department: 'System Administration',
          role: 'Admin',
          status: 'Active',
          bio: 'Primary platform administrator with full operational authority.',
          permissions: ALL_PERMISSION_IDS,
          registeredDate: fbUser?.metadata?.creationTime || nowIso,
          lastLogin: fbUser?.metadata?.lastSignInTime || nowIso,
          points: 0,
        };
        await db.collection('staffs').updateOne(
          { _id: uid as any },
          { $setOnInsert: adminDoc },
          { upsert: true }
        );
      }
    }

    const finalDocs = await db.collection('staffs').find({}).toArray();

    const staffs = finalDocs
      .map((raw: any) => {
        const id = String(raw._id || raw.uid || raw.id || '').trim();
        const uid = String(raw.uid || id).trim();
        const email = String(raw.email || '').trim();
        const emailLower = email.toLowerCase();
        const role = normalizeStaffRole(raw.role);

        if (!role || isSeedDemoStaff(uid, emailLower, raw)) return null;

        const fbUser = (uid && byUid.get(uid)) || (emailLower && byEmail.get(emailLower)) || null;
        const resolvedName =
          String(raw.name || fbUser?.displayName || email.split('@')[0] || 'Staff Member').trim();

        return {
          id,
          uid: fbUser?.uid || uid,
          name: resolvedName,
          email: email || fbUser?.email || '',
          mobileNumber: String(raw.mobileNumber || fbUser?.phoneNumber || '').trim(),
          avatar: String(raw.avatar || fbUser?.photoURL || '').trim(),
          department: String(raw.department || getDefaultDepartmentForRole(role)).trim(),
          role,
          status: raw.status === 'Inactive' ? 'Inactive' : 'Active',
          bio: String(raw.bio || '').trim(),
          permissions:
            role === 'Admin'
              ? ALL_PERMISSION_IDS
              : Array.isArray(raw.permissions)
              ? normalizePermissionIds(raw.permissions)
              : getDefaultPermissionsForRole(role),
          registeredDate:
            raw.registeredDate || fbUser?.metadata?.creationTime || new Date().toISOString(),
          lastLogin:
            raw.lastLogin || fbUser?.metadata?.lastSignInTime || raw.registeredDate || new Date().toISOString(),
          isBootstrapAdmin: bootstrapEmails.has(emailLower),
          isCurrentSessionUser:
            Boolean(admin.uid && (uid === admin.uid || id === admin.uid)) ||
            Boolean(admin.email && emailLower === admin.email.toLowerCase()),
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null)
      .sort((a, b) => {
        const rank = { Admin: 0, Manager: 1, Staff: 2 };
        const roleDiff = rank[a.role] - rank[b.role];
        if (roleDiff !== 0) return roleDiff;
        return new Date(b.registeredDate).getTime() - new Date(a.registeredDate).getTime();
      });

    const summary = {
      total: staffs.length,
      admins: staffs.filter((s) => s.role === 'Admin').length,
      managers: staffs.filter((s) => s.role === 'Manager').length,
      staffCount: staffs.filter((s) => s.role === 'Staff').length,
      active: staffs.filter((s) => s.status === 'Active').length,
    };

    return NextResponse.json({
      staffs,
      summary,
      currentUser: {
        uid: admin.uid,
        email: admin.email || '',
        role: admin.role || 'Admin',
      },
    });
  } catch (err: any) {
    console.error('Error fetching staffs:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to load staff accounts' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || !hasStaffPermission(admin.role, admin.permissions, 'manage_staffs')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const name = String(body?.name || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const role = normalizeStaffRole(body?.role);

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Valid staff name is required.' }, { status: 400 });
    }
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid work email is required.' }, { status: 400 });
    }
    if (!role || !ALLOWED_STAFF_ROLES.has(role)) {
      return NextResponse.json(
        { error: 'Staff role must be Admin, Manager, or Staff. Customers belong in /admin/customers.' },
        { status: 400 }
      );
    }

    const db = await getMongoDb();
    const existing = await db.collection('staffs').findOne({
      $or: [
        { email },
        { email: { $regex: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } },
      ],
    });
    if (existing) {
      return NextResponse.json(
        { error: `A staff account with email ${email} already exists.` },
        { status: 409 }
      );
    }

    // Link existing Firebase Auth UID if the team member has registered/signed in
    let linkedUid = `staff_${Date.now()}`;
    let fbPhoto = '';
    try {
      const { auth } = await import('@/lib/firebase-admin');
      if (auth && typeof auth.getUserByEmail === 'function') {
        const fbUser = await auth.getUserByEmail(email);
        if (fbUser?.uid) {
          linkedUid = fbUser.uid;
          fbPhoto = fbUser.photoURL || '';
        }
      }
    } catch {
      // No pre-existing Firebase Auth record for this email yet; UID links automatically on sign-in
    }

    const nowIso = new Date().toISOString();
    const permissions =
      role === 'Admin'
        ? ALL_PERMISSION_IDS
        : Array.isArray(body?.permissions)
        ? normalizePermissionIds(body.permissions)
        : getDefaultPermissionsForRole(role);

    const docToInsert = {
      _id: linkedUid,
      uid: linkedUid,
      name,
      email,
      mobileNumber: String(body?.mobileNumber || '').trim(),
      department: String(body?.department || getDefaultDepartmentForRole(role)).trim(),
      role,
      status: body?.status === 'Inactive' ? 'Inactive' : 'Active',
      avatar: String(body?.avatar || fbPhoto || '').trim(),
      bio: String(body?.bio || '').trim(),
      permissions,
      registeredDate: nowIso,
      lastLogin: nowIso,
    };

    await db.collection('staffs').updateOne(
      { _id: linkedUid as any },
      { $set: docToInsert },
      { upsert: true }
    );

    // Ensure staff member does not remain in shopping carts or pending cart automations
    await Promise.all([
      db.collection('user_carts').deleteMany({
        $or: [{ _id: linkedUid as any }, { userId: linkedUid }, { userEmail: email }],
      }),
      db.collection('automation_jobs').deleteMany({
        status: 'pending',
        $or: [{ userId: linkedUid }, { userEmail: email }],
      }),
    ]);

    return NextResponse.json(
      {
        staff: {
          ...docToInsert,
          id: linkedUid,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Error creating staff member:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to add staff member' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || !hasStaffPermission(admin.role, admin.permissions, 'manage_staffs')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = String(body?.id || body?._id || body?.uid || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Staff ID is required.' }, { status: 400 });
    }

    const db = await getMongoDb();
    const existing = await db.collection('staffs').findOne({
      $or: [{ _id: id as any }, { uid: id }],
    });
    if (!existing) {
      return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.email === 'string' && body.email.trim()) {
      updates.email = body.email.trim().toLowerCase();
    }
    if (typeof body.mobileNumber === 'string') {
      updates.mobileNumber = body.mobileNumber.trim();
    }
    if (typeof body.department === 'string' && body.department.trim()) {
      updates.department = body.department.trim();
    }
    if (typeof body.avatar === 'string') {
      updates.avatar = body.avatar.trim();
    }
    if (typeof body.bio === 'string') {
      updates.bio = body.bio.trim();
    }
    if (Array.isArray(body.permissions)) {
      updates.permissions = normalizePermissionIds(body.permissions);
    }
    if (body.role !== undefined) {
      const normalizedRole = normalizeStaffRole(body.role);
      if (!normalizedRole || !ALLOWED_STAFF_ROLES.has(normalizedRole)) {
        return NextResponse.json(
          { error: 'Staff role must be Admin, Manager, or Staff.' },
          { status: 400 }
        );
      }
      updates.role = normalizedRole;
    }
    if (body.status === 'Active' || body.status === 'Inactive') {
      const isSelf =
        id === admin.uid ||
        existing.uid === admin.uid ||
        (admin.email && String(existing.email || '').toLowerCase() === admin.email.toLowerCase());
      if (isSelf && body.status === 'Inactive') {
        return NextResponse.json(
          { error: 'You cannot deactivate your own active admin session.' },
          { status: 400 }
        );
      }
      updates.status = body.status;
    }

    // Resolve Firebase UID if email changed or UID was provisional
    const targetEmail = updates.email || String(existing.email || '').trim().toLowerCase();
    if (targetEmail && String(existing.uid || '').startsWith('staff_')) {
      try {
        const { auth } = await import('@/lib/firebase-admin');
        if (auth && typeof auth.getUserByEmail === 'function') {
          const fbUser = await auth.getUserByEmail(targetEmail);
          if (fbUser?.uid) {
            updates.uid = fbUser.uid;
          }
        }
      } catch {}
    }

    await db.collection('staffs').updateOne({ _id: existing._id }, { $set: updates });
    const updatedDoc = await db.collection('staffs').findOne({ _id: existing._id });

    return NextResponse.json({
      success: true,
      staff: updatedDoc
        ? {
            ...updatedDoc,
            id: String(updatedDoc._id || updatedDoc.uid || id),
          }
        : null,
    });
  } catch (err: any) {
    console.error('Error updating staff member:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to update staff member' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || !hasStaffPermission(admin.role, admin.permissions, 'manage_staffs')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const url = new URL(req.url);
    let id = url.searchParams.get('id')?.trim() || '';
    if (!id) {
      const body = await req.json().catch(() => null);
      id = String(body?.id || '').trim();
    }

    if (!id) {
      return NextResponse.json({ error: 'Staff ID is required.' }, { status: 400 });
    }

    const db = await getMongoDb();
    const existing = await db.collection('staffs').findOne({
      $or: [{ _id: id as any }, { uid: id }],
    });

    if (!existing) {
      return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
    }

    const isSelf =
      id === admin.uid ||
      existing.uid === admin.uid ||
      (admin.email && String(existing.email || '').toLowerCase() === admin.email.toLowerCase());
    if (isSelf) {
      return NextResponse.json(
        { error: 'You cannot delete your own active admin account.' },
        { status: 400 }
      );
    }

    await Promise.all([
      db.collection('staffs').deleteOne({ _id: existing._id }),
      db.collection('users').deleteMany({
        $or: [
          { _id: existing._id },
          { uid: existing.uid || id },
          ...(existing.email ? [{ email: existing.email }] : []),
        ],
      }),
    ]);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Error deleting staff member:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to delete staff member' },
      { status: 500 }
    );
  }
}
