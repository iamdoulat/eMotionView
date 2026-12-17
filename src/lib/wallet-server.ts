import 'server-only';
import crypto from 'crypto';
import type { Db } from 'mongodb';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { escapeRegex } from '@/lib/security';

export type WalletTransactionType = 'credit' | 'debit' | 'refund' | 'voucher';

export interface WalletTransactionRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  type: WalletTransactionType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  referenceId?: string;
  voucherCode?: string;
  createdBy?: string;
  createdAt: string;
}

export interface WalletVoucherRecord {
  id: string;
  code: string;
  amount: number;
  description?: string;
  maxUses?: number | null;
  usedCount: number;
  redeemedBy: string[];
  expiresAt?: string | null;
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

function roundMoney(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Resolves the authoritative wallet deduction amount capped by the customer's DB balance and order total.
 */
export async function resolveAuthorizedWalletDeduction(
  user: { uid: string; email?: string; name?: string; phone?: string },
  requestedAmount: number,
  maxTotal: number
): Promise<number> {
  const cleanReq = roundMoney(requestedAmount);
  const cleanMax = roundMoney(maxTotal);
  if (cleanReq <= 0 || cleanMax <= 0) return 0;

  const db = await getMongoDb();
  const customer = await findCustomerDocForWallet(db, {
    uid: user.uid,
    email: user.email,
    phone: user.phone,
  });
  const avail = roundMoney(customer?.walletBalance ?? 0);
  if (avail <= 0) return 0;
  return Math.max(0, roundMoney(Math.min(cleanReq, avail, cleanMax)));
}

/**
 * Resolves a customer document by uid, id, email, or phone number.
 */
export async function findCustomerDocForWallet(
  db: Db,
  identifier: { uid?: string; id?: string; email?: string; phone?: string }
): Promise<any | null> {
  const clauses: any[] = [];
  const uid = String(identifier.uid || identifier.id || '').trim();
  const email = String(identifier.email || '').trim();
  const phone = String(identifier.phone || '').trim();

  if (uid) {
    clauses.push({ _id: uid as any }, { id: uid }, { uid });
  }
  if (email) {
    clauses.push({ email }, { email: email.toLowerCase() });
  }
  if (phone && phone !== 'N/A') {
    clauses.push({ mobileNumber: phone });
  }

  if (clauses.length === 0) return null;
  return db.collection('customers').findOne(normalizeMongoFilter({ $or: clauses } as any));
}

/**
 * Ensures a customer document exists in MongoDB so wallet operations always have a canonical record.
 */
export async function ensureCustomerWalletDoc(
  db: Db,
  user: { uid: string; email?: string; name?: string; phone?: string }
): Promise<any> {
  const existing = await findCustomerDocForWallet(db, {
    uid: user.uid,
    email: user.email,
    phone: user.phone,
  });
  if (existing) {
    if (existing.walletBalance === undefined || existing.walletBalance === null) {
      await db.collection('customers').updateOne(
        { _id: existing._id },
        { $set: { walletBalance: 0 } }
      );
      existing.walletBalance = 0;
    }
    return existing;
  }

  const nowIso = new Date().toISOString();
  const doc = {
    _id: user.uid as any,
    id: user.uid,
    uid: user.uid,
    name: user.name?.trim() || user.email?.split('@')[0] || 'Customer',
    email: user.email?.trim() || '',
    mobileNumber: user.phone?.trim() || '',
    role: 'Customer',
    status: 'Active',
    points: 0,
    walletBalance: 0,
    registeredDate: nowIso,
    lastLogin: nowIso,
    updatedAt: nowIso,
  };
  await db.collection('customers').insertOne(doc);
  return doc;
}

/**
 * Applies an atomic wallet credit, refund, voucher, or debit and records a transaction row.
 */
export async function applyWalletTransaction(params: {
  customerIdentifier: { uid?: string; id?: string; email?: string; phone?: string; name?: string };
  type: WalletTransactionType;
  amount: number;
  description: string;
  referenceId?: string;
  voucherCode?: string;
  createdBy?: string;
}): Promise<{
  customerId: string;
  balanceBefore: number;
  balanceAfter: number;
  transaction: WalletTransactionRecord;
}> {
  const db = await getMongoDb();
  const cleanAmount = roundMoney(params.amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Wallet transaction amount must be greater than zero.');
  }

  let customer = await findCustomerDocForWallet(db, params.customerIdentifier);
  if (!customer) {
    const uid = String(params.customerIdentifier.uid || params.customerIdentifier.id || '').trim();
    if (!uid) {
      throw new Error('Customer record not found for wallet update.');
    }
    customer = await ensureCustomerWalletDoc(db, {
      uid,
      email: params.customerIdentifier.email,
      name: params.customerIdentifier.name,
      phone: params.customerIdentifier.phone,
    });
  }

  const nowIso = new Date().toISOString();
  const isDebit = params.type === 'debit';
  const delta = isDebit ? -cleanAmount : cleanAmount;

  const filter: any = { _id: customer._id };
  if (isDebit) {
    filter.walletBalance = { $gte: cleanAmount };
  }

  const updateRes = await db.collection('customers').findOneAndUpdate(
    filter,
    {
      $inc: { walletBalance: delta },
      $set: { updatedAt: nowIso },
    },
    { returnDocument: 'after' }
  );

  const updatedDoc: any = updateRes && typeof updateRes === 'object' && 'value' in updateRes
    ? updateRes.value
    : updateRes;

  if (!updatedDoc) {
    const latest = await db.collection('customers').findOne({ _id: customer._id });
    const avail = roundMoney(latest?.walletBalance ?? customer.walletBalance ?? 0);
    throw new Error(
      isDebit
        ? `Insufficient wallet balance (available: ${avail}, required: ${cleanAmount}).`
        : 'Failed to update customer wallet.'
    );
  }

  const balanceAfter = roundMoney(updatedDoc.walletBalance);
  const balanceBefore = roundMoney(balanceAfter - delta);
  const canonicalCustomerId = String(updatedDoc.uid || updatedDoc.id || updatedDoc._id);

  const txId = `wtx_${crypto.randomUUID()}`;
  const txRecord: WalletTransactionRecord = {
    id: txId,
    customerId: canonicalCustomerId,
    customerName: String(updatedDoc.name || params.customerIdentifier.name || 'Customer'),
    customerEmail: String(updatedDoc.email || params.customerIdentifier.email || ''),
    type: params.type,
    amount: cleanAmount,
    balanceBefore,
    balanceAfter,
    description: params.description.trim() || 'Wallet adjustment',
    ...(params.referenceId ? { referenceId: params.referenceId } : {}),
    ...(params.voucherCode ? { voucherCode: params.voucherCode.toUpperCase() } : {}),
    ...(params.createdBy ? { createdBy: params.createdBy } : {}),
    createdAt: nowIso,
  };

  await db.collection('wallet_transactions').insertOne({
    ...txRecord,
    _id: txId as any,
  });

  return {
    customerId: canonicalCustomerId,
    balanceBefore,
    balanceAfter,
    transaction: txRecord,
  };
}

/**
 * Atomically redeems a wallet voucher code and credits the customer's wallet balance.
 */
export async function redeemWalletVoucher(params: {
  code: string;
  customerIdentifier: { uid?: string; id?: string; email?: string; phone?: string; name?: string };
  actorEmail?: string;
}): Promise<{
  voucherCode: string;
  amount: number;
  balanceAfter: number;
  transaction: WalletTransactionRecord;
}> {
  const db = await getMongoDb();
  const cleanCode = String(params.code || '').trim().toUpperCase();
  if (!cleanCode) {
    throw new Error('Please enter a wallet voucher code.');
  }

  let customer = await findCustomerDocForWallet(db, params.customerIdentifier);
  if (!customer && params.customerIdentifier.uid) {
    customer = await ensureCustomerWalletDoc(db, {
      uid: params.customerIdentifier.uid,
      email: params.customerIdentifier.email,
      name: params.customerIdentifier.name,
      phone: params.customerIdentifier.phone,
    });
  }
  if (!customer) {
    throw new Error('Customer account not found.');
  }

  const customerKey = String(customer.uid || customer.id || customer._id);
  const voucher = (await db.collection('wallet_vouchers').findOne({
    code: { $regex: new RegExp(`^${escapeRegex(cleanCode)}$`, 'i') },
  })) as any;

  if (!voucher) {
    throw new Error(`Wallet voucher "${cleanCode}" is invalid.`);
  }
  if (voucher.isActive === false) {
    throw new Error(`Wallet voucher "${cleanCode}" is disabled.`);
  }
  if (voucher.expiresAt && new Date() > new Date(voucher.expiresAt)) {
    throw new Error(`Wallet voucher "${cleanCode}" has expired.`);
  }

  const amount = roundMoney(voucher.amount);
  if (amount <= 0) {
    throw new Error('Voucher has an invalid amount.');
  }

  const alreadyRedeemed = Array.isArray(voucher.redeemedBy) && voucher.redeemedBy.includes(customerKey);
  if (alreadyRedeemed) {
    throw new Error(`You have already redeemed voucher "${cleanCode}".`);
  }

  const maxUses =
    voucher.maxUses !== undefined && voucher.maxUses !== null ? Number(voucher.maxUses) : null;
  if (maxUses !== null && Number(voucher.usedCount || 0) >= maxUses) {
    throw new Error(`Voucher "${cleanCode}" has reached its redemption limit.`);
  }

  const claimFilter: any = {
    _id: voucher._id,
    isActive: { $ne: false },
    redeemedBy: { $ne: customerKey },
  };
  if (maxUses !== null) {
    claimFilter.usedCount = { $lt: maxUses };
  }

  const claimRes = await db.collection('wallet_vouchers').updateOne(claimFilter, {
    $inc: { usedCount: 1 },
    $addToSet: { redeemedBy: customerKey },
    $set: { updatedAt: new Date().toISOString() },
  });

  if (claimRes.matchedCount === 0) {
    throw new Error(`Voucher "${cleanCode}" could not be redeemed (already used or limit reached).`);
  }

  const credit = await applyWalletTransaction({
    customerIdentifier: {
      uid: customerKey,
      id: String(customer._id),
      email: String(customer.email || params.customerIdentifier.email || ''),
      name: String(customer.name || params.customerIdentifier.name || ''),
    },
    type: 'voucher',
    amount,
    description: voucher.description
      ? `Voucher ${cleanCode}: ${voucher.description}`
      : `Redeemed wallet voucher ${cleanCode}`,
    voucherCode: cleanCode,
    createdBy: params.actorEmail || customer.email || 'customer',
  });

  return {
    voucherCode: cleanCode,
    amount,
    balanceAfter: credit.balanceAfter,
    transaction: credit.transaction,
  };
}
