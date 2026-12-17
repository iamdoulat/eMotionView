import 'server-only';
import type { NextRequest } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import { generateTransactionId } from '@/lib/trx-id';
import { isAdminRole, type AuthenticatedUser } from '@/lib/server-auth';
import { finalizeAndPersistOrder, type ComputedOrderSummary, type RequestedCartItem } from '@/lib/order-server';
import type { Order, PaymentMethod } from '@/lib/placeholder-data';

export interface DecryptedBkashConfig {
  isEnabled: boolean;
  isSandbox: boolean;
  baseURL: string;
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
}

export interface DecryptedSslcommerzConfig {
  isEnabled: boolean;
  isSandbox: boolean;
  baseURL: string;
  storeId: string;
  storePassword: string;
}

export function resolveSiteOrigin(req: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return req.nextUrl.origin;
}

export function normalizeCheckoutInput(body: any, user: AuthenticatedUser) {
  const rawItems: RequestedCartItem[] = Array.isArray(body?.items) ? body.items : [];
  const addr = body?.shippingAddress && typeof body.shippingAddress === 'object' ? body.shippingAddress : {};

  const firstName = String(addr.firstName || '').trim().slice(0, 60);
  const lastName = String(addr.lastName || '').trim().slice(0, 60);
  const fullName = String(
    addr.fullName || `${firstName} ${lastName}`.trim() || body?.customerName || user.email?.split('@')[0] || 'Customer'
  )
    .trim()
    .slice(0, 120);
  const phone = String(addr.phone || '').trim().slice(0, 40);
  const street = String(addr.street || addr.address || '').trim().slice(0, 300);
  const upazila = String(addr.upazila || '').trim().slice(0, 80);
  const city = String(addr.city || '').trim().slice(0, 80);
  const state = String(addr.state || city).trim().slice(0, 80);
  const zipCode = String(addr.zipCode || '').trim().slice(0, 30);
  const country = String(addr.country || 'Bangladesh').trim().slice(0, 80);
  const addressType = addr.addressType === 'office' ? 'office' : 'home';
  const customerEmail = String(addr.email || user.email || '').trim().slice(0, 160);

  if (!fullName || !phone || !street || !city) {
    throw new Error('Shipping full name, phone, street address, and city are required.');
  }

  return {
    items: rawItems,
    shippingMethodId: typeof body?.shippingMethodId === 'string' ? body.shippingMethodId.trim() : undefined,
    couponCode: typeof body?.couponCode === 'string' ? body.couponCode.trim() : undefined,
    walletAmountUsed: Math.max(0, Math.round((Number(body?.walletAmountUsed || 0) || 0) * 100) / 100),
    customerName: fullName,
    customerEmail,
    customerAvatar: typeof body?.customerAvatar === 'string' ? body.customerAvatar.slice(0, 500) : '',
    notes: typeof body?.notes === 'string' ? body.notes.trim().slice(0, 500) : undefined,
    shippingAddress: {
      fullName,
      ...(firstName ? { firstName } : {}),
      ...(lastName ? { lastName } : {}),
      street,
      ...(upazila ? { upazila } : {}),
      city,
      state,
      zipCode,
      country,
      phone,
      addressType,
    } as Order['shippingAddress'],
  };
}

export async function getStoreCurrency(): Promise<string> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'currency' as any });
    return String(doc?.currency || 'BDT');
  } catch {
    return 'BDT';
  }
}

export async function getDecryptedBkashConfig(): Promise<DecryptedBkashConfig | null> {
  const db = await getMongoDb();
  const doc = await db.collection('admin_settings').findOne({ _id: 'bkash_payment' as any });
  if (!doc) return null;

  const isSandbox = Boolean(doc.isSandbox);
  return {
    isEnabled: Boolean(doc.isEnabled),
    isSandbox,
    baseURL: isSandbox
      ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
      : 'https://tokenized.pay.bka.sh/v1.2.0-beta',
    appKey: decryptSecret(doc.appKey).trim(),
    appSecret: decryptSecret(doc.appSecret).trim(),
    username: decryptSecret(doc.username).trim(),
    password: decryptSecret(doc.password).trim(),
  };
}

export async function grantBkashToken(cfg: DecryptedBkashConfig) {
  const res = await fetch(`${cfg.baseURL}/tokenized/checkout/token/grant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      username: cfg.username,
      password: cfg.password,
    },
    body: JSON.stringify({
      app_key: cfg.appKey,
      app_secret: cfg.appSecret,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok || !data?.id_token) {
    throw new Error(data?.statusMessage || data?.msg || 'Failed to obtain bKash authorization token.');
  }
  return data;
}

export async function createBkashPayment(
  cfg: DecryptedBkashConfig,
  idToken: string,
  payload: {
    amount: string;
    currency?: string;
    merchantInvoiceNumber: string;
    callbackURL: string;
    payerReference: string;
  }
) {
  const res = await fetch(`${cfg.baseURL}/tokenized/checkout/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: idToken,
      'x-app-key': cfg.appKey,
    },
    body: JSON.stringify({
      mode: '0011',
      payerReference: payload.payerReference,
      callbackURL: payload.callbackURL,
      amount: payload.amount,
      currency: payload.currency || 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: payload.merchantInvoiceNumber,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok || !data?.paymentID || !data?.bkashURL) {
    throw new Error(data?.statusMessage || data?.errorMessage || 'Failed to create bKash payment.');
  }
  return data;
}

export async function executeBkashPayment(cfg: DecryptedBkashConfig, idToken: string, paymentID: string) {
  const res = await fetch(`${cfg.baseURL}/tokenized/checkout/execute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: idToken,
      'x-app-key': cfg.appKey,
    },
    body: JSON.stringify({ paymentID }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.statusMessage || 'Failed to execute bKash payment.');
  }
  return data;
}

export async function queryBkashPayment(cfg: DecryptedBkashConfig, idToken: string, paymentID: string) {
  const res = await fetch(`${cfg.baseURL}/tokenized/checkout/payment/status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: idToken,
      'x-app-key': cfg.appKey,
    },
    body: JSON.stringify({ paymentID }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.statusMessage || 'Failed to query bKash payment status.');
  }
  return data;
}

export async function getDecryptedSslcommerzConfig(): Promise<DecryptedSslcommerzConfig | null> {
  const db = await getMongoDb();
  const doc = await db.collection('admin_settings').findOne({ _id: 'sslcommerz_payment' as any });
  if (!doc) return null;

  const isSandbox = Boolean(doc.isSandbox);
  return {
    isEnabled: Boolean(doc.isEnabled),
    isSandbox,
    baseURL: isSandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com',
    storeId: decryptSecret(doc.storeId).trim(),
    storePassword: decryptSecret(doc.storePassword).trim(),
  };
}

export async function initSslcommerzSession(cfg: DecryptedSslcommerzConfig, fields: Record<string, any>) {
  const formData = new FormData();
  formData.append('store_id', cfg.storeId);
  formData.append('store_passwd', cfg.storePassword);

  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null) {
      formData.append(k, String(v));
    }
  }

  const res = await fetch(`${cfg.baseURL}/gwprocess/v4/api.php`, {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok || data?.status !== 'SUCCESS' || !data?.GatewayPageURL) {
    throw new Error(data?.failedreason || 'SSLCommerz session initialization failed.');
  }
  return data;
}

export async function validateSslcommerzTransaction(cfg: DecryptedSslcommerzConfig, valId: string) {
  const qs = new URLSearchParams({
    val_id: valId,
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    format: 'json',
  });
  const res = await fetch(`${cfg.baseURL}/validator/api/validationserverAPI.php?${qs.toString()}`, {
    method: 'GET',
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error('SSLCommerz validation API request failed.');
  }
  return data;
}

export interface PendingGatewayOrder {
  _id: string;
  gateway: 'bkash' | 'sslcommerz';
  orderId: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  customerAvatar: string;
  currency: string;
  shippingAddress: Order['shippingAddress'];
  notes?: string;
  computed: ComputedOrderSummary;
  walletAmountUsed?: number;
  expectedTotal: number;
  consumed?: boolean;
  trxID?: string;
  createdAt: string;
  expiresAt: string;
}

export async function savePendingGatewayOrder(pending: PendingGatewayOrder) {
  const db = await getMongoDb();
  await db.collection('pending_orders').replaceOne(
    { _id: pending._id as any },
    pending as any,
    { upsert: true }
  );
}

export async function finalizePendingGatewayOrder(params: {
  pendingKey: string;
  gateway: 'bkash' | 'sslcommerz';
  actorUser?: AuthenticatedUser | null;
  verifiedAmount: number;
  paymentMethod: PaymentMethod;
  paymentDetails: Order['paymentDetails'];
}) {
  const { pendingKey, gateway, actorUser, verifiedAmount, paymentMethod, paymentDetails } = params;
  const db = await getMongoDb();

  const pending = (await db.collection('pending_orders').findOne({
    _id: pendingKey as any,
    gateway,
  })) as PendingGatewayOrder | null;

  if (!pending) {
    return { ok: false as const, status: 404, error: 'Pending checkout session not found or expired.' };
  }

  if (actorUser && pending.userId !== actorUser.uid && !isAdminRole(actorUser.role)) {
    return { ok: false as const, status: 403, error: 'Forbidden: Order belongs to another account.' };
  }

  if (pending.consumed) {
    return {
      ok: true as const,
      alreadyProcessed: true,
      orderId: pending.orderId,
      orderNumber: pending.orderNumber,
      trxID: pending.trxID || paymentDetails?.trxID || paymentDetails?.transactionId || '',
    };
  }

  if (!Number.isFinite(verifiedAmount) || Math.abs(verifiedAmount - pending.expectedTotal) > 0.5) {
    return {
      ok: false as const,
      status: 400,
      error: `Paid amount (${verifiedAmount}) does not match expected order total (${pending.expectedTotal}).`,
    };
  }

  const finalTrxId =
    paymentDetails?.trxID ||
    paymentDetails?.transactionId ||
    generateTransactionId(paymentMethod);

  // Atomically claim so browser callback + gateway IPN never create duplicate orders or double-decrement stock
  const claim = await db.collection('pending_orders').updateOne(
    { _id: pendingKey as any, gateway, consumed: { $ne: true } },
    {
      $set: {
        consumed: true,
        consumedAt: new Date().toISOString(),
        trxID: finalTrxId,
      },
    }
  );

  if (claim.matchedCount === 0) {
    const fresh = (await db.collection('pending_orders').findOne({
      _id: pendingKey as any,
      gateway,
    })) as PendingGatewayOrder | null;
    return {
      ok: true as const,
      alreadyProcessed: true,
      orderId: fresh?.orderId || pending.orderId,
      orderNumber: fresh?.orderNumber || pending.orderNumber,
      trxID: fresh?.trxID || finalTrxId,
    };
  }

  await finalizeAndPersistOrder({
    orderId: pending.orderId,
    orderNumber: pending.orderNumber,
    user: { uid: pending.userId, email: pending.customerEmail },
    customerName: pending.customerName,
    customerAvatar: pending.customerAvatar,
    currency: pending.currency || 'BDT',
    shippingAddress: pending.shippingAddress,
    notes: pending.notes,
    paymentMethod,
    paymentStatus: 'completed',
    paymentDetails: {
      ...paymentDetails,
      method: paymentMethod,
      status: 'completed',
      trxID: finalTrxId,
      transactionId: finalTrxId,
    },
    computed: pending.computed,
    walletAmountUsed: pending.walletAmountUsed,
  });

  return {
    ok: true as const,
    alreadyProcessed: false,
    orderId: pending.orderId,
    orderNumber: pending.orderNumber,
    trxID: finalTrxId,
  };
}
