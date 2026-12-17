import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/server-auth';
import { escapeRegex } from '@/lib/security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const docs = await db.collection('wallet_vouchers').find({}).sort({ createdAt: -1 }).toArray();
    const vouchers = (docs as any[]).map((v) => ({
      id: String(v.id || v._id),
      code: String(v.code || ''),
      amount: Number(v.amount || 0),
      description: String(v.description || ''),
      maxUses: v.maxUses ?? null,
      usedCount: Number(v.usedCount || 0),
      expiresAt: v.expiresAt || null,
      isActive: v.isActive !== false,
      createdBy: v.createdBy ? String(v.createdBy) : '',
      createdAt: String(v.createdAt || ''),
    }));
    return NextResponse.json({ vouchers });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to load vouchers.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const body = await req.json();
    const code = String(body?.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const amount = Math.round((Number(body?.amount) || 0) * 100) / 100;
    const description = String(body?.description || '').trim();
    const maxUses =
      body?.maxUses !== undefined && body?.maxUses !== null && String(body.maxUses).trim() !== ''
        ? Math.max(1, Math.floor(Number(body.maxUses)))
        : null;
    const expiresAt =
      typeof body?.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null;

    if (!code || code.length < 3) {
      return NextResponse.json(
        { error: 'Voucher code must be at least 3 alphanumeric characters.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Voucher amount must be greater than zero.' }, { status: 400 });
    }

    const existing = await db.collection('wallet_vouchers').findOne({
      code: { $regex: new RegExp(`^${escapeRegex(code)}$`, 'i') },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Voucher code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const id = `wv_${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    const voucher = {
      _id: id as any,
      id,
      code,
      amount,
      description,
      maxUses,
      usedCount: 0,
      redeemedBy: [] as string[],
      expiresAt,
      isActive: true,
      createdBy: admin.email || admin.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await db.collection('wallet_vouchers').insertOne(voucher);
    return NextResponse.json({ success: true, voucher });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to create voucher.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Voucher ID is required.' }, { status: 400 });
    }

    const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
    if (typeof body?.isActive === 'boolean') updates.isActive = body.isActive;
    if (typeof body?.description === 'string') updates.description = body.description.trim();

    await db.collection('wallet_vouchers').updateOne(
      normalizeMongoFilter({ _id: id } as any),
      { $set: updates }
    );
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update voucher.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const id = String(req.nextUrl.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Voucher ID is required.' }, { status: 400 });
    }
    const db = await getMongoDb();
    await db.collection('wallet_vouchers').deleteOne(normalizeMongoFilter({ _id: id } as any));
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete voucher.' }, { status: 400 });
  }
}
