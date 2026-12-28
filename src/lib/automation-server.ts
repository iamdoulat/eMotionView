import 'server-only';
import crypto from 'crypto';
import { getMongoDb } from '@/lib/mongodb';
import {
  getStaffAndAdminIdentifiers,
  isStaffOrAdminAccount,
  type AuthenticatedUser,
} from '@/lib/server-auth';
import {
  getGeneralStoreSettings,
  getNotificationSettings,
  sendSMTPEmail,
  sendSMSNotification,
  sendWhatsAppMessage,
} from '@/lib/notifications';
import {
  EMAIL_ITEMS_PLACEHOLDER,
  getRootSiteUrl,
  renderTemplate,
  resolveEmailImageUrl,
  wrapEmailInBrandedTemplate,
} from '@/lib/notification-templates';
import {
  type AutomationFlowNode,
  type AutomationJobLog,
  type AutomationTriggerType,
  type AutomationWorkflow,
  delayToMs,
  getDefaultAutomationWorkflows,
  normalizeAndVerifyMobileNumber,
  normalizeWorkflowNodes,
} from '@/lib/automation-workflows';

export const WORKFLOWS_COLLECTION = 'automation_workflows';
export const JOBS_COLLECTION = 'automation_jobs';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface UserAutomationSummary {
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled' | 'idle';
  pendingCount: number;
  sentCount: number;
  failedCount: number;
  cancelledCount: number;
  lastChannel?: 'email' | 'whatsapp' | 'sms';
  lastRunAt?: string;
  nextRunAt?: string;
  lastCouponCode?: string;
  lastError?: string;
}

async function ensureStarterWorkflows(): Promise<void> {
  const db = await getMongoDb();
  const count = await db.collection(WORKFLOWS_COLLECTION).countDocuments({});
  if (count > 0) return;

  const starters = getDefaultAutomationWorkflows();
  for (const wf of starters) {
    await db.collection(WORKFLOWS_COLLECTION).updateOne(
      { _id: wf.id as any },
      { $setOnInsert: { ...wf, _id: wf.id as any } },
      { upsert: true }
    );
  }
}

export async function listAutomationWorkflows(): Promise<AutomationWorkflow[]> {
  await ensureStarterWorkflows();
  const db = await getMongoDb();
  const docs = await db
    .collection(WORKFLOWS_COLLECTION)
    .find({})
    .sort({ updatedAt: -1 })
    .toArray();

  return docs.map((d: any) => ({
    id: String(d.id || d._id),
    name: String(d.name || 'Untitled Workflow'),
    description: String(d.description || ''),
    trigger: d.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart',
    enabled: Boolean(d.enabled),
    ...(typeof d.aiPrompt === 'string' && d.aiPrompt ? { aiPrompt: d.aiPrompt } : {}),
    isAiDraft: Boolean(d.isAiDraft),
    nodes: normalizeWorkflowNodes(
      d.nodes,
      d.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart'
    ),
    createdAt: String(d.createdAt || new Date().toISOString()),
    updatedAt: String(d.updatedAt || new Date().toISOString()),
  }));
}

export async function listAutomationJobs(limit = 50): Promise<AutomationJobLog[]> {
  const db = await getMongoDb();
  const docs = await db
    .collection(JOBS_COLLECTION)
    .find({})
    .sort({ createdAt: -1 })
    .limit(Math.max(1, Math.min(200, limit)))
    .toArray();

  return docs.map((d: any) => ({
    id: String(d.id || d._id),
    workflowId: String(d.workflowId || ''),
    workflowName: String(d.workflowName || 'Automation'),
    nodeId: String(d.nodeId || ''),
    trigger: d.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart',
    channel:
      d.channel === 'whatsapp' || d.channel === 'sms' ? d.channel : 'email',
    userId: String(d.userId || ''),
    userName: String(d.userName || 'Customer'),
    ...(d.userEmail ? { userEmail: String(d.userEmail) } : {}),
    ...(d.userPhone ? { userPhone: String(d.userPhone) } : {}),
    status:
      d.status === 'sent' || d.status === 'failed' || d.status === 'cancelled'
        ? d.status
        : 'pending',
    ...(d.generatedCouponCode ? { generatedCouponCode: String(d.generatedCouponCode) } : {}),
    ...(typeof d.discountPercent === 'number' ? { discountPercent: d.discountPercent } : {}),
    runAt: String(d.runAt || d.createdAt || new Date().toISOString()),
    ...(d.executedAt ? { executedAt: String(d.executedAt) } : {}),
    ...(d.errorMessage ? { errorMessage: String(d.errorMessage) } : {}),
    createdAt: String(d.createdAt || new Date().toISOString()),
  }));
}

export async function saveAutomationWorkflow(
  input: Partial<AutomationWorkflow>
): Promise<AutomationWorkflow> {
  const db = await getMongoDb();
  const trigger: AutomationTriggerType =
    input.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart';
  const id =
    typeof input.id === 'string' && input.id.trim()
      ? input.id.trim()
      : `wf-${crypto.randomUUID().slice(0, 8)}`;

  const existing = await db.collection(WORKFLOWS_COLLECTION).findOne({ _id: id as any });
  const nowIso = new Date().toISOString();

  const doc: AutomationWorkflow = {
    id,
    name: String(input.name || 'Custom Automation Flow').trim().slice(0, 120),
    description: String(input.description || '').trim().slice(0, 400),
    trigger,
    enabled: Boolean(input.enabled),
    ...(typeof input.aiPrompt === 'string' && input.aiPrompt.trim()
      ? { aiPrompt: input.aiPrompt.trim().slice(0, 1500) }
      : {}),
    isAiDraft: false,
    nodes: normalizeWorkflowNodes(input.nodes, trigger),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await db.collection(WORKFLOWS_COLLECTION).replaceOne(
    { _id: id as any },
    { ...doc, _id: id as any },
    { upsert: true }
  );

  return doc;
}

export async function deleteAutomationWorkflow(workflowId: string): Promise<void> {
  const id = workflowId.trim();
  if (!id) return;
  const db = await getMongoDb();
  await Promise.all([
    db.collection(WORKFLOWS_COLLECTION).deleteOne({ _id: id as any }),
    db.collection(JOBS_COLLECTION).updateMany(
      { workflowId: id, status: 'pending' },
      {
        $set: {
          status: 'cancelled',
          errorMessage: 'Workflow deleted by admin',
          executedAt: new Date().toISOString(),
        },
      }
    ),
  ]);
}

export async function createAutomationDiscountCoupon(
  percent: 5 | 10,
  userId: string,
  trigger: AutomationTriggerType
): Promise<string> {
  const db = await getMongoDb();
  const prefix = trigger === 'wishlist_added' ? `WISH${percent}` : `CART${percent}`;
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const code = `${prefix}-${suffix}`;
  const now = new Date();
  const endDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const couponId = `auto-${code.toLowerCase()}`;

  await db.collection('coupons').insertOne({
    _id: couponId as any,
    id: couponId,
    code,
    title: `${percent}% Off ${trigger === 'wishlist_added' ? 'Wishlist' : 'Cart Recovery'} Offer`,
    description: `Auto-generated ${percent}% discount code for customer ${userId}`,
    discountType: 'percentage',
    discountAmount: percent,
    usageLimit: 1,
    usedCount: 0,
    isActive: true,
    startDate: now.toISOString(),
    endDate: endDate.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    autoGeneratedForUserId: userId,
    autoTrigger: trigger,
  });

  return code;
}

async function resolveUserProfile(userId: string) {
  const db = await getMongoDb();
  const [customerDoc, userDoc] = await Promise.all([
    db.collection('customers').findOne({ $or: [{ _id: userId as any }, { uid: userId }] }),
    db.collection('users').findOne({ $or: [{ _id: userId as any }, { uid: userId }] }),
  ]);
  const profile: any = { ...(userDoc || {}), ...(customerDoc || {}) };
  const fullNameFromParts = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
  const userCountry = String(profile.shippingAddress?.country || profile.country || '').trim();
  return {
    userName: String(
      profile.name || profile.displayName || fullNameFromParts || profile.email || 'Valued Customer'
    ).trim(),
    userEmail: String(profile.email || '').trim(),
    userPhone: String(profile.mobileNumber || profile.phone || '').trim(),
    userCountry,
  };
}

export async function cancelPendingCartAutomationJobs(
  userId: string,
  reason = 'Customer completed purchase or cleared cart'
): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  const db = await getMongoDb();
  await db.collection(JOBS_COLLECTION).updateMany(
    { userId: uid, trigger: 'abandoned_cart', status: 'pending' },
    { $set: { status: 'cancelled', errorMessage: reason, executedAt: new Date().toISOString() } }
  );
}

async function enqueueMatchingWorkflows(params: {
  trigger: AutomationTriggerType;
  userId: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  itemsSummary: { name: string; quantity: number; price: number; image?: string }[];
  subtotal: number;
  cartSignature?: string;
  bypassDailyLimit?: boolean;
}) {
  const { trigger, userId, itemsSummary, subtotal, bypassDailyLimit } = params;
  if (!userId || itemsSummary.length === 0) return;
  if (await isStaffOrAdminAccount(userId, params.userEmail)) return;

  await ensureStarterWorkflows();
  const db = await getMongoDb();
  const workflows = await db
    .collection(WORKFLOWS_COLLECTION)
    .find({ trigger, enabled: true })
    .toArray();

  if (workflows.length === 0) return;

  const profile = await resolveUserProfile(userId);
  const userName = params.userName || profile.userName;
  const userEmail = params.userEmail || profile.userEmail;
  const userPhone = params.userPhone || profile.userPhone;
  const userCountry = profile.userCountry;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const oneDayAgoIso = new Date(now - ONE_DAY_MS).toISOString();

  // Cancel any outdated pending jobs for this user+trigger when cart/wishlist updates so timers reset cleanly
  await db.collection(JOBS_COLLECTION).updateMany(
    { userId, trigger, status: 'pending' },
    {
      $set: {
        status: 'cancelled',
        errorMessage: 'Replaced by newer customer activity',
        executedAt: nowIso,
      },
    }
  );

  for (const wfRaw of workflows) {
    const wfId = String(wfRaw.id || wfRaw._id);
    const wfName = String(wfRaw.name || 'Automation Flow');

    if (!bypassDailyLimit) {
      const alreadySentToday = await db.collection(JOBS_COLLECTION).findOne({
        userId,
        workflowId: wfId,
        trigger,
        status: 'sent',
        createdAt: { $gte: oneDayAgoIso },
      });
      if (alreadySentToday) {
        continue;
      }
    }

    const nodes = normalizeWorkflowNodes(wfRaw.nodes, trigger);

    let cumulativeDelayMs = 0;
    let inheritedOffer: 'none' | '5' | '10' = 'none';
    let verifyConfig: {
      defaultCountryCode?: string;
      profileCountry?: string;
      matchProfileCountry?: boolean;
      stripDoubleZero?: boolean;
      stopIfInvalid?: boolean;
    } | null = null;

    for (const node of nodes) {
      if (node.enabled === false) continue;

      if (node.type === 'verify_number') {
        verifyConfig = {
          defaultCountryCode: node.defaultCountryCode || '+880',
          ...(userCountry ? { profileCountry: userCountry } : {}),
          matchProfileCountry: node.matchProfileCountry !== false,
          stripDoubleZero: node.stripDoubleZero !== false,
          stopIfInvalid: node.stopIfInvalid !== false,
        };
        continue;
      }

      if (node.type === 'delay') {
        cumulativeDelayMs += delayToMs(node.delayAmount ?? 1, node.delayUnit ?? 'hours');
        continue;
      }

      if (node.type === 'discount') {
        if (node.discountOffer === '5' || node.discountOffer === '10') {
          inheritedOffer = node.discountOffer;
        }
        continue;
      }

      if (node.type === 'email' || node.type === 'whatsapp' || node.type === 'sms') {
        const effectiveOffer =
          node.discountOffer && node.discountOffer !== 'none'
            ? node.discountOffer
            : inheritedOffer;

        const jobId = `job-${crypto.randomUUID().slice(0, 12)}`;
        const runAtIso = new Date(now + cumulativeDelayMs).toISOString();
        const normalizedPhonePreview =
          verifyConfig && userPhone
            ? normalizeAndVerifyMobileNumber(userPhone, verifyConfig).formatted || userPhone
            : userPhone;

        await db.collection(JOBS_COLLECTION).insertOne({
          _id: jobId as any,
          id: jobId,
          workflowId: wfId,
          workflowName: wfName,
          nodeId: node.id,
          trigger,
          channel: node.type,
          userId,
          userName,
          userEmail,
          userPhone: normalizedPhonePreview,
          ...(verifyConfig && (node.type === 'whatsapp' || node.type === 'sms')
            ? { numberVerification: verifyConfig }
            : {}),
          nodeSnapshot: {
            ...node,
            discountOffer: effectiveOffer,
          },
          itemsSummary,
          subtotal,
          status: 'pending',
          runAt: runAtIso,
          createdAt: nowIso,
        });
      }
    }
  }

  // Immediately process any 0-delay (immediate) actions
  await processDueAutomationJobs(25).catch((err) => {
    console.error('Immediate automation processing error:', err);
  });
}

export async function enqueueAutomationForCart(
  user: AuthenticatedUser,
  items: Array<{ name: string; quantity: number; price: number; image?: string }>
): Promise<void> {
  if (!items || items.length === 0) {
    await cancelPendingCartAutomationJobs(user.uid, 'Customer cleared cart');
    return;
  }

  const subtotal = Math.round(
    items.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 1), 0) * 100
  ) / 100;

  await enqueueMatchingWorkflows({
    trigger: 'abandoned_cart',
    userId: user.uid,
    userEmail: user.email || '',
    itemsSummary: items.map((it) => ({
      name: String(it.name || 'Product'),
      quantity: Math.max(1, Number(it.quantity || 1)),
      price: Math.max(0, Number(it.price || 0)),
      image: it.image ? String(it.image) : undefined,
    })),
    subtotal,
  });
}

export async function enqueueAutomationForWishlist(
  userId: string,
  productIds: string[]
): Promise<void> {
  if (!userId || !Array.isArray(productIds) || productIds.length === 0) return;
  const db = await getMongoDb();

  const productDocs = await db
    .collection('products')
    .find({}, { projection: { _id: 1, id: 1, name: 1, price: 1, image: 1, images: 1 } })
    .toArray();

  const pMap = new Map<string, any>();
  for (const p of productDocs) {
    if ((p as any)._id) pMap.set(String((p as any)._id), p);
    if ((p as any).id) pMap.set(String((p as any).id), p);
  }

  const itemsSummary = productIds
    .map((pid) => pMap.get(String(pid)))
    .filter(Boolean)
    .slice(0, 10)
    .map((p: any) => ({
      name: String(p.name || 'Saved Product'),
      quantity: 1,
      price: Math.max(0, Number(p.price || 0)),
      image: String(p.image || (Array.isArray(p.images) ? p.images[0] : '') || '') || undefined,
    }));

  if (itemsSummary.length === 0) return;

  const subtotal = Math.round(
    itemsSummary.reduce((s, it) => s + it.price, 0) * 100
  ) / 100;

  await enqueueMatchingWorkflows({
    trigger: 'wishlist_added',
    userId,
    itemsSummary,
    subtotal,
  });
}

async function isTriggerStillValidBeforeDispatch(job: any): Promise<{ valid: boolean; reason?: string }> {
  const db = await getMongoDb();
  const uid = String(job.userId || '').trim();
  if (!uid) return { valid: false, reason: 'Missing userId' };

  if (job.trigger === 'abandoned_cart') {
    const cartDoc = await db.collection('user_carts').findOne({ _id: uid as any });
    if (!cartDoc || !Array.isArray((cartDoc as any).items) || (cartDoc as any).items.length === 0) {
      return { valid: false, reason: 'Cart is now empty' };
    }
    const createdTs = Date.parse(String(job.createdAt || ''));
    if (Number.isFinite(createdTs)) {
      const recentOrder = await db.collection('orders').findOne({
        userId: uid,
        status: { $ne: 'Cancelled' },
        date: { $gte: new Date(createdTs).toISOString() },
      });
      if (recentOrder) {
        return { valid: false, reason: 'Customer already completed purchase' };
      }
    }
    return { valid: true };
  }

  if (job.trigger === 'wishlist_added') {
    const wl = await db.collection('wishlists').findOne({ _id: uid as any });
    if (!wl || !Array.isArray((wl as any).productIds) || (wl as any).productIds.length === 0) {
      return { valid: false, reason: 'Wishlist is now empty' };
    }
    return { valid: true };
  }

  return { valid: true };
}

export async function dispatchSingleWorkflowNode(params: {
  trigger: AutomationTriggerType;
  workflowId: string;
  workflowName: string;
  node: AutomationFlowNode;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  itemsSummary: { name: string; quantity: number; price: number; image?: string }[];
  subtotal: number;
  numberVerification?: {
    defaultCountryCode?: string;
    profileCountry?: string;
    matchProfileCountry?: boolean;
    stripDoubleZero?: boolean;
    stopIfInvalid?: boolean;
  } | null;
}): Promise<{
  success: boolean;
  message?: string;
  generatedCouponCode?: string;
  discountPercent?: number;
}> {
  const {
    trigger,
    workflowId,
    workflowName,
    node,
    userId,
    userName,
    userEmail,
    userPhone,
    itemsSummary,
    subtotal,
    numberVerification,
  } = params;

  const [notifSettings, generalStore] = await Promise.all([
    getNotificationSettings(),
    getGeneralStoreSettings(),
  ]);
  const rootUrl = getRootSiteUrl(generalStore);

  const fallbackTemplates =
    trigger === 'wishlist_added'
      ? notifSettings.templates?.wishlistReminder
      : notifSettings.templates?.abandonedCart;

  const rawBody =
    node.messageBody?.trim() ||
    (node.type === 'whatsapp'
      ? fallbackTemplates?.whatsapp?.body
      : node.type === 'sms'
        ? fallbackTemplates?.sms?.body
        : fallbackTemplates?.email?.body) ||
    '';

  const rawSubject =
    node.subject?.trim() ||
    fallbackTemplates?.email?.subject ||
    `Special Reminder from ${generalStore.storeName}`;

  const combinedText = `${rawSubject}\n${rawBody}\n${node.ctaLabel || ''}`;
  const needs5 =
    node.discountOffer === '5' || combinedText.includes('{discountCode5}');
  const needs10 =
    node.discountOffer === '10' || combinedText.includes('{discountCode10}');

  let code5 = '';
  let code10 = '';
  if (needs5) {
    code5 = await createAutomationDiscountCoupon(5, userId, trigger);
  }
  if (needs10) {
    code10 = await createAutomationDiscountCoupon(10, userId, trigger);
  }

  const activeOfferCode =
    node.discountOffer === '10'
      ? code10
      : node.discountOffer === '5'
        ? code5
        : code5 || code10;
  const activeOfferPct =
    node.discountOffer === '10'
      ? '10%'
      : node.discountOffer === '5'
        ? '5%'
        : code10
          ? '10%'
          : code5
            ? '5%'
            : '';

  const itemsText = itemsSummary
    .map((i) => `• ${i.name} (x${i.quantity})`)
    .join('\n');
  const itemsCount = String(
    itemsSummary.reduce((acc, i) => acc + (i.quantity || 1), 0) || 1
  );

  const vars: Record<string, string> = {
    customerName: userName || 'Valued Customer',
    customerEmail: userEmail || '',
    customerPhone: userPhone || '',
    itemsList: itemsText || 'Your selected items',
    itemsCount,
    cartItemsCount: itemsCount,
    cartTotal: `৳${Number(subtotal || 0).toLocaleString()}`,
    totalAmount: `৳${Number(subtotal || 0).toLocaleString()}`,
    cartUrl: `${rootUrl}/cart`,
    checkoutUrl: activeOfferCode
      ? `${rootUrl}/checkout?coupon=${encodeURIComponent(activeOfferCode)}`
      : `${rootUrl}/checkout`,
    wishlistUrl: `${rootUrl}/wishlist`,
    accountUrl: `${rootUrl}/account`,
    discountCode: activeOfferCode || '',
    discountPercent: activeOfferPct || '',
    discountCode5: code5 || activeOfferCode || '',
    discountCode10: code10 || activeOfferCode || '',
    storeName: generalStore.storeName || notifSettings.smtp?.fromName || 'Online Store',
    storePhone: generalStore.phone || '09677460460',
    storeEmail: generalStore.email || 'orders@motionview.com.bd',
    storeLogo: resolveEmailImageUrl(generalStore.logo, rootUrl),
    year: String(new Date().getFullYear()),
  };

  let dispatchRes: { success: boolean; message?: string } = {
    success: false,
    message: 'Skipped',
  };

  if (node.type === 'email') {
    if (!userEmail) {
      dispatchRes = { success: false, message: 'Customer email missing' };
    } else {
      // Backfill missing product images from MongoDB so older queued jobs also show images
      let emailItems = itemsSummary.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        image: item.image ? resolveEmailImageUrl(item.image, rootUrl) : '',
      }));

      const missingNames = emailItems
        .filter((it) => !it.image && it.name)
        .map((it) => it.name);
      if (missingNames.length > 0) {
        try {
          const db = await getMongoDb();
          const matchedProducts = await db
            .collection('products')
            .find(
              { name: { $in: missingNames } },
              { projection: { name: 1, image: 1, images: 1 } }
            )
            .toArray();
          const imgByName = new Map<string, string>();
          for (const p of matchedProducts as any[]) {
            const img = String(
              p.image || (Array.isArray(p.images) ? p.images[0] : '') || ''
            ).trim();
            if (p.name && img) {
              imgByName.set(String(p.name), resolveEmailImageUrl(img, rootUrl));
            }
          }
          emailItems = emailItems.map((it) =>
            it.image ? it : { ...it, image: imgByName.get(it.name) || '' }
          );
        } catch (err) {
          console.error('Failed to backfill email product images:', err);
        }
      }

      const renderedSubject = renderTemplate(rawSubject, vars);
      const emailVars =
        emailItems.length > 0
          ? { ...vars, itemsList: EMAIL_ITEMS_PLACEHOLDER }
          : vars;
      let renderedBody = renderTemplate(rawBody, emailVars);
      if (
        node.ctaLabel &&
        node.ctaUrl &&
        !/\[button:[^|\]]+\|[^\]]+\]/i.test(renderedBody)
      ) {
        const resolvedCtaUrl = renderTemplate(node.ctaUrl, vars);
        renderedBody += `\n\n[button:${renderTemplate(node.ctaLabel, vars)}|${resolvedCtaUrl}]`;
      }
      const html = wrapEmailInBrandedTemplate(renderedSubject, renderedBody, vars, emailItems);
      dispatchRes = await sendSMTPEmail(
        notifSettings.smtp,
        userEmail,
        renderedSubject,
        html
      );
    }
  } else if (node.type === 'whatsapp') {
    const verifiedPhone = normalizeAndVerifyMobileNumber(userPhone, numberVerification || undefined);
    if (!verifiedPhone.valid || !verifiedPhone.formatted) {
      dispatchRes = {
        success: false,
        message: `Blocked by Number Verification: ${verifiedPhone.reason || 'Customer mobile number unavailable or invalid'}`,
      };
    } else {
      dispatchRes = await sendWhatsAppMessage(
        notifSettings.whatsapp,
        verifiedPhone.formatted,
        renderTemplate(rawBody, vars)
      );
    }
  } else if (node.type === 'sms') {
    const verifiedPhone = normalizeAndVerifyMobileNumber(userPhone, numberVerification || undefined);
    if (!verifiedPhone.valid || !verifiedPhone.formatted) {
      dispatchRes = {
        success: false,
        message: `Blocked by Number Verification: ${verifiedPhone.reason || 'Customer mobile number unavailable or invalid'}`,
      };
    } else {
      dispatchRes = await sendSMSNotification(
        notifSettings.sms,
        verifiedPhone.formatted,
        renderTemplate(rawBody, vars)
      );
    }
  }

  // Record in notification_logs for visibility in Logs tab
  try {
    const db = await getMongoDb();
    await db.collection('notification_logs').insertOne({
      event: trigger,
      workflowId,
      workflowName,
      customerEmail: userEmail,
      customerPhone: userPhone,
      generatedCouponCode: activeOfferCode || undefined,
      timestamp: new Date().toISOString(),
      result: {
        email: {
          attempted: node.type === 'email',
          success: node.type === 'email' && dispatchRes.success,
          message: node.type === 'email' ? dispatchRes.message : undefined,
        },
        whatsapp: {
          attempted: node.type === 'whatsapp',
          success: node.type === 'whatsapp' && dispatchRes.success,
          message: node.type === 'whatsapp' ? dispatchRes.message : undefined,
        },
        sms: {
          attempted: node.type === 'sms',
          success: node.type === 'sms' && dispatchRes.success,
          message: node.type === 'sms' ? dispatchRes.message : undefined,
        },
      },
    });
  } catch (err) {
    console.error('Failed to log automation notification:', err);
  }

  return {
    ...dispatchRes,
    ...(activeOfferCode ? { generatedCouponCode: activeOfferCode } : {}),
    ...(activeOfferPct
      ? { discountPercent: Number(activeOfferPct.replace('%', '')) }
      : {}),
  };
}

const STALE_LOCK_MS = 5 * 60 * 1000; // Reclaim jobs stuck in "processing" > 5 min
const MAX_JOB_ATTEMPTS = 3;

export async function processDueAutomationJobs(maxBatch = 30): Promise<{
  processed: number;
  sent: number;
  cancelled: number;
  failed: number;
  retried: number;
}> {
  const db = await getMongoDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const staleCutoffIso = new Date(nowMs - STALE_LOCK_MS).toISOString();

  // Recover orphaned jobs whose worker process crashed or timed out
  await db.collection(JOBS_COLLECTION).updateMany(
    { status: 'processing', lockedAt: { $lte: staleCutoffIso } },
    { $set: { status: 'pending', runAt: nowIso }, $unset: { lockedAt: '' } }
  ).catch(() => {});

  const dueJobs = await db
    .collection(JOBS_COLLECTION)
    .find({ status: 'pending', runAt: { $lte: nowIso } })
    .sort({ runAt: 1 })
    .limit(Math.max(1, Math.min(100, maxBatch)))
    .toArray();

  let sent = 0;
  let cancelled = 0;
  let failed = 0;
  let retried = 0;

  for (const job of dueJobs) {
    // Claim job atomically with lock timestamp to prevent double-execution across concurrent requests
    const claim = await db.collection(JOBS_COLLECTION).findOneAndUpdate(
      { _id: (job as any)._id, status: 'pending' },
      { $set: { status: 'processing', lockedAt: nowIso }, $inc: { attempts: 1 } }
    );
    if (!claim) continue;
    const attempts = Number((job as any).attempts || 0) + 1;

    const validity = await isTriggerStillValidBeforeDispatch(job);
    if (!validity.valid) {
      await db.collection(JOBS_COLLECTION).updateOne(
        { _id: (job as any)._id },
        {
          $set: {
            status: 'cancelled',
            errorMessage: validity.reason || 'Condition no longer applicable',
            executedAt: new Date().toISOString(),
          },
        }
      );
      cancelled += 1;
      continue;
    }

    const node = (job as any).nodeSnapshot as AutomationFlowNode;
    const jobVerifyCfg = (job as any).numberVerification as
      | {
        defaultCountryCode?: string;
        profileCountry?: string;
        matchProfileCountry?: boolean;
        stripDoubleZero?: boolean;
        stopIfInvalid?: boolean;
      }
      | undefined;

    // Re-resolve latest customer phone & profile country in case user updated profile after job enqueue
    const freshProfile = (job as any).userId
      ? await resolveUserProfile(String((job as any).userId))
      : null;
    const rawJobPhone = String(freshProfile?.userPhone || (job as any).userPhone || '').trim();
    const effectiveVerifyCfg = jobVerifyCfg
      ? {
        ...jobVerifyCfg,
        profileCountry: freshProfile?.userCountry || jobVerifyCfg.profileCountry || '',
      }
      : undefined;

    if (
      (node.type === 'whatsapp' || node.type === 'sms') &&
      effectiveVerifyCfg &&
      effectiveVerifyCfg.stopIfInvalid !== false
    ) {
      const verifyCheck = normalizeAndVerifyMobileNumber(rawJobPhone, effectiveVerifyCfg);
      if (!verifyCheck.valid) {
        await db.collection(JOBS_COLLECTION).updateOne(
          { _id: (job as any)._id },
          {
            $set: {
              status: 'cancelled',
              errorMessage: `Number Verification locked ${node.type.toUpperCase()}: ${verifyCheck.reason || 'Mobile number unavailable or invalid'}`,
              executedAt: new Date().toISOString(),
            },
          }
        );
        cancelled += 1;
        continue;
      }
    }

    const res = await dispatchSingleWorkflowNode({
      trigger: (job as any).trigger,
      workflowId: String((job as any).workflowId || ''),
      workflowName: String((job as any).workflowName || 'Automation Flow'),
      node,
      userId: String((job as any).userId || ''),
      userName: String(freshProfile?.userName || (job as any).userName || 'Customer'),
      userEmail: String(freshProfile?.userEmail || (job as any).userEmail || ''),
      userPhone: rawJobPhone,
      itemsSummary: Array.isArray((job as any).itemsSummary) ? (job as any).itemsSummary : [],
      subtotal: Number((job as any).subtotal || 0),
      numberVerification: effectiveVerifyCfg || null,
    });

    const isPermanentBlock =
      typeof res.message === 'string' &&
      /Blocked by Number Verification|email missing|invalid|unavailable/i.test(res.message);

    if (res.success) {
      await db.collection(JOBS_COLLECTION).updateOne(
        { _id: (job as any)._id },
        {
          $set: {
            status: 'sent',
            ...(res.generatedCouponCode ? { generatedCouponCode: res.generatedCouponCode } : {}),
            ...(typeof res.discountPercent === 'number'
              ? { discountPercent: res.discountPercent }
              : {}),
            executedAt: new Date().toISOString(),
          },
          $unset: { lockedAt: '' },
        }
      );
      sent += 1;
    } else if (!isPermanentBlock && attempts < MAX_JOB_ATTEMPTS) {
      // Exponential backoff retry (2m, 8m) for transient SMTP/SMS/WhatsApp network failures
      const backoffMs = Math.pow(2, attempts) * 60_000;
      const nextRunIso = new Date(Date.now() + backoffMs).toISOString();
      await db.collection(JOBS_COLLECTION).updateOne(
        { _id: (job as any)._id },
        {
          $set: {
            status: 'pending',
            runAt: nextRunIso,
            errorMessage: `Attempt ${attempts}/${MAX_JOB_ATTEMPTS} failed: ${res.message || 'transient error'}. Retrying at ${nextRunIso}`,
          },
          $unset: { lockedAt: '' },
        }
      );
      retried += 1;
    } else {
      await db.collection(JOBS_COLLECTION).updateOne(
        { _id: (job as any)._id },
        {
          $set: {
            status: 'failed',
            ...(res.message ? { errorMessage: res.message } : {}),
            executedAt: new Date().toISOString(),
          },
          $unset: { lockedAt: '' },
        }
      );
      failed += 1;
    }
  }

  return {
    processed: dueJobs.length,
    sent,
    cancelled,
    failed,
    retried,
  };
}

export async function getUserAutomationSummaryMap(
  userIds: string[],
  trigger: AutomationTriggerType
): Promise<Map<string, UserAutomationSummary>> {
  const result = new Map<string, UserAutomationSummary>();
  if (!userIds || userIds.length === 0) return result;

  const db = await getMongoDb();
  const docs = await db
    .collection(JOBS_COLLECTION)
    .find({ userId: { $in: userIds }, trigger })
    .sort({ createdAt: -1 })
    .limit(1000)
    .toArray();

  const grouped = new Map<string, any[]>();
  for (const d of docs) {
    const uid = String((d as any).userId || '').trim();
    if (!uid) continue;
    const arr = grouped.get(uid) || [];
    arr.push(d);
    grouped.set(uid, arr);
  }

  for (const uid of userIds) {
    const list = grouped.get(uid) || [];
    if (list.length === 0) {
      result.set(uid, {
        status: 'idle',
        pendingCount: 0,
        sentCount: 0,
        failedCount: 0,
        cancelledCount: 0,
      });
      continue;
    }

    let pendingCount = 0;
    let processingCount = 0;
    let sentCount = 0;
    let failedCount = 0;
    let cancelledCount = 0;
    let nextRunAt: string | undefined;
    let latestDone: any = null;

    for (const job of list) {
      if (job.status === 'pending') {
        pendingCount += 1;
        if (!nextRunAt || String(job.runAt) < nextRunAt) {
          nextRunAt = String(job.runAt);
        }
      } else if (job.status === 'processing') {
        processingCount += 1;
      } else {
        if (job.status === 'sent') sentCount += 1;
        else if (job.status === 'failed') failedCount += 1;
        else if (job.status === 'cancelled') cancelledCount += 1;

        if (!latestDone) latestDone = job;
      }
    }

    const latestJob = latestDone || list[0];
    const status: UserAutomationSummary['status'] =
      processingCount > 0
        ? 'sending'
        : pendingCount > 0
          ? 'pending'
          : sentCount > 0
            ? 'sent'
            : failedCount > 0
              ? 'failed'
              : cancelledCount > 0
                ? 'cancelled'
                : 'idle';

    result.set(uid, {
      status,
      pendingCount,
      sentCount,
      failedCount,
      cancelledCount,
      lastChannel: latestJob?.channel,
      lastRunAt: latestJob?.executedAt || latestJob?.runAt || latestJob?.createdAt,
      ...(nextRunAt ? { nextRunAt } : {}),
      ...(latestJob?.generatedCouponCode
        ? { lastCouponCode: String(latestJob.generatedCouponCode) }
        : {}),
      ...(latestJob?.errorMessage ? { lastError: String(latestJob.errorMessage) } : {}),
    });
  }

  return result;
}

/**
 * Daily sweep ensuring every registered user with an active/abandoned Cart or Wishlist
 * receives active workflow automations once per day (if not already sent/pending in the last 24h).
 */
export async function runDailyAutomationSweep(): Promise<{
  cartUsersQueued: number;
  wishlistUsersQueued: number;
  jobsSummary: { processed: number; sent: number; cancelled: number; failed: number };
}> {
  await ensureStarterWorkflows();
  const db = await getMongoDb();
  const oneDayAgoIso = new Date(Date.now() - ONE_DAY_MS).toISOString();

  const [workflows, carts, wishlists, recentJobs] = await Promise.all([
    db.collection(WORKFLOWS_COLLECTION).find({ enabled: true }).toArray(),
    db.collection('user_carts').find({}).toArray(),
    db.collection('wishlists').find({}).toArray(),
    db
      .collection(JOBS_COLLECTION)
      .find({
        $or: [{ status: 'pending' }, { status: 'sent', createdAt: { $gte: oneDayAgoIso } }],
      })
      .project({ userId: 1, trigger: 1 })
      .toArray(),
  ]);

  const hasCartWf = workflows.some((w: any) => w.trigger === 'abandoned_cart');
  const hasWishlistWf = workflows.some((w: any) => w.trigger === 'wishlist_added');

  const staffIds = await getStaffAndAdminIdentifiers();

  const recentSet = new Set(
    recentJobs.map((j: any) => `${String(j.userId)}:${String(j.trigger)}`)
  );

  let cartUsersQueued = 0;
  if (hasCartWf) {
    for (const c of carts as any[]) {
      const uid = String(c.userId || c._id || '').trim();
      const mail = String(c.userEmail || '').trim().toLowerCase();
      const items = Array.isArray(c.items) ? c.items : [];
      if (!uid || items.length === 0) continue;
      if (staffIds.uids.has(uid) || (mail && staffIds.emails.has(mail))) continue;
      if (recentSet.has(`${uid}:abandoned_cart`)) continue;

      const subtotal = Math.round(
        items.reduce((s: number, it: any) => s + Number(it.price || 0) * Number(it.quantity || 1), 0) * 100
      ) / 100;

      await enqueueMatchingWorkflows({
        trigger: 'abandoned_cart',
        userId: uid,
        userName: c.userName,
        userEmail: c.userEmail,
        userPhone: c.userPhone,
        itemsSummary: items.map((it: any) => ({
          name: String(it.name || 'Product'),
          quantity: Math.max(1, Number(it.quantity || 1)),
          price: Math.max(0, Number(it.price || 0)),
          image: it.image ? String(it.image) : undefined,
        })),
        subtotal,
      });
      cartUsersQueued += 1;
    }
  }

  let wishlistUsersQueued = 0;
  if (hasWishlistWf) {
    const productDocs = await db
      .collection('products')
      .find({}, { projection: { _id: 1, id: 1, name: 1, price: 1, image: 1, images: 1 } })
      .toArray();
    const pMap = new Map<string, any>();
    for (const p of productDocs) {
      if ((p as any)._id) pMap.set(String((p as any)._id), p);
      if ((p as any).id) pMap.set(String((p as any).id), p);
    }

    for (const wl of wishlists as any[]) {
      const uid = String(wl.userId || wl._id || '').trim();
      const pids = Array.isArray(wl.productIds) ? wl.productIds : [];
      if (!uid || pids.length === 0) continue;
      if (staffIds.uids.has(uid)) continue;
      if (recentSet.has(`${uid}:wishlist_added`)) continue;

      const itemsSummary = pids
        .map((pid: any) => pMap.get(String(pid)))
        .filter(Boolean)
        .slice(0, 10)
        .map((p: any) => ({
          name: String(p.name || 'Saved Product'),
          quantity: 1,
          price: Math.max(0, Number(p.price || 0)),
          image: String(p.image || (Array.isArray(p.images) ? p.images[0] : '') || '') || undefined,
        }));
      if (itemsSummary.length === 0) continue;

      const subtotal = Math.round(
        itemsSummary.reduce((s: number, it: any) => s + it.price, 0) * 100
      ) / 100;

      await enqueueMatchingWorkflows({
        trigger: 'wishlist_added',
        userId: uid,
        itemsSummary,
        subtotal,
      });
      wishlistUsersQueued += 1;
    }
  }

  const jobsSummary = await processDueAutomationJobs(50);
  return { cartUsersQueued, wishlistUsersQueued, jobsSummary };
}

/**
 * Manually triggers and immediately executes notification steps for a single customer
 * when an admin clicks Run Notification -> Yes on /admin/ccart.
 */
export async function runAutomationForSingleUser(params: {
  trigger: AutomationTriggerType;
  userId: string;
}): Promise<{
  sentCount: number;
  cancelledCount: number;
  failedCount: number;
  channels: string[];
  details: string[];
}> {
  const { trigger, userId } = params;
  const uid = userId.trim();
  if (!uid) throw new Error('userId is required');

  const profile = await resolveUserProfile(uid);
  if (await isStaffOrAdminAccount(uid, profile.userEmail)) {
    throw new Error('Staff and Admin accounts are excluded from customer automation campaigns.');
  }

  await ensureStarterWorkflows();
  const db = await getMongoDb();

  let itemsSummary: { name: string; quantity: number; price: number; image?: string }[] = [];
  let subtotal = 0;

  if (trigger === 'abandoned_cart') {
    const cartDoc = (await db.collection('user_carts').findOne({ _id: uid as any })) as any;
    const rawItems = Array.isArray(cartDoc?.items) ? cartDoc.items : [];
    itemsSummary = rawItems.map((it: any) => ({
      name: String(it.name || 'Product'),
      quantity: Math.max(1, Number(it.quantity || 1)),
      price: Math.max(0, Number(it.price || 0)),
      image: it.image ? String(it.image) : undefined,
    }));
    subtotal = Math.round(
      itemsSummary.reduce((s, it) => s + it.price * it.quantity, 0) * 100
    ) / 100;
  } else {
    const wlDoc = (await db.collection('wishlists').findOne({
      $or: [{ _id: uid as any }, { userId: uid }],
    })) as any;
    const pids = Array.isArray(wlDoc?.productIds) ? wlDoc.productIds : [];
    const productDocs = await db
      .collection('products')
      .find({}, { projection: { _id: 1, id: 1, name: 1, price: 1, image: 1, images: 1 } })
      .toArray();
    const pMap = new Map<string, any>();
    for (const p of productDocs) {
      if ((p as any)._id) pMap.set(String((p as any)._id), p);
      if ((p as any).id) pMap.set(String((p as any).id), p);
    }
    itemsSummary = pids
      .map((pid: any) => pMap.get(String(pid)))
      .filter(Boolean)
      .slice(0, 10)
      .map((p: any) => ({
        name: String(p.name || 'Saved Product'),
        quantity: 1,
        price: Math.max(0, Number(p.price || 0)),
        image: String(p.image || (Array.isArray(p.images) ? p.images[0] : '') || '') || undefined,
      }));
    subtotal = Math.round(itemsSummary.reduce((s, it) => s + it.price, 0) * 100) / 100;
  }

  if (itemsSummary.length === 0) {
    throw new Error(
      trigger === 'wishlist_added'
        ? 'Customer wishlist has no active products.'
        : 'Customer cart has no active products.'
    );
  }

  let workflows: any[] = await db
    .collection(WORKFLOWS_COLLECTION)
    .find({ trigger, enabled: true })
    .toArray();

  if (workflows.length === 0) {
    const fallbackWf = await db.collection(WORKFLOWS_COLLECTION).findOne({ trigger });
    workflows = fallbackWf
      ? [fallbackWf]
      : [
          getDefaultAutomationWorkflows().find((w) => w.trigger === trigger) ||
            getDefaultAutomationWorkflows()[0],
        ];
  }

  let sentCount = 0;
  let cancelledCount = 0;
  let failedCount = 0;
  const channels: string[] = [];
  const details: string[] = [];
  const nowIso = new Date().toISOString();

  for (const wfRaw of workflows) {
    const wfId = String((wfRaw as any).id || (wfRaw as any)._id);
    const wfName = String((wfRaw as any).name || 'Manual Notification Run');
    const nodes = normalizeWorkflowNodes((wfRaw as any).nodes, trigger);

    let inheritedOffer: 'none' | '5' | '10' = 'none';
    let verifyConfig: {
      defaultCountryCode?: string;
      profileCountry?: string;
      matchProfileCountry?: boolean;
      stripDoubleZero?: boolean;
      stopIfInvalid?: boolean;
    } | null = null;

    for (const node of nodes) {
      if (node.enabled === false) continue;
      if (node.type === 'delay') continue; // Manual run dispatches selected channels immediately
      if (node.type === 'verify_number') {
        verifyConfig = {
          defaultCountryCode: node.defaultCountryCode || '+880',
          ...(profile.userCountry ? { profileCountry: profile.userCountry } : {}),
          matchProfileCountry: node.matchProfileCountry !== false,
          stripDoubleZero: node.stripDoubleZero !== false,
          stopIfInvalid: node.stopIfInvalid !== false,
        };
        continue;
      }
      if (node.type === 'discount') {
        if (node.discountOffer === '5' || node.discountOffer === '10') {
          inheritedOffer = node.discountOffer;
        }
        continue;
      }

      if (node.type === 'email' || node.type === 'whatsapp' || node.type === 'sms') {
        const effectiveOffer =
          node.discountOffer && node.discountOffer !== 'none'
            ? node.discountOffer
            : inheritedOffer;

        const jobId = `job-${crypto.randomUUID().slice(0, 12)}`;
        channels.push(node.type.toUpperCase());

        if (
          (node.type === 'whatsapp' || node.type === 'sms') &&
          verifyConfig &&
          verifyConfig.stopIfInvalid !== false
        ) {
          const check = normalizeAndVerifyMobileNumber(profile.userPhone, verifyConfig);
          if (!check.valid) {
            const lockMsg = `Number Verification locked ${node.type.toUpperCase()}: ${check.reason}`;
            await db.collection(JOBS_COLLECTION).insertOne({
              _id: jobId as any,
              id: jobId,
              workflowId: wfId,
              workflowName: wfName,
              nodeId: node.id,
              trigger,
              channel: node.type,
              userId: uid,
              userName: profile.userName,
              userEmail: profile.userEmail,
              userPhone: profile.userPhone,
              status: 'cancelled',
              errorMessage: lockMsg,
              runAt: nowIso,
              executedAt: nowIso,
              createdAt: nowIso,
            });
            cancelledCount += 1;
            details.push(lockMsg);
            continue;
          }
        }

        const res = await dispatchSingleWorkflowNode({
          trigger,
          workflowId: wfId,
          workflowName: wfName,
          node: { ...node, discountOffer: effectiveOffer },
          userId: uid,
          userName: profile.userName,
          userEmail: profile.userEmail,
          userPhone: profile.userPhone,
          itemsSummary,
          subtotal,
          numberVerification: verifyConfig,
        });

        await db.collection(JOBS_COLLECTION).insertOne({
          _id: jobId as any,
          id: jobId,
          workflowId: wfId,
          workflowName: wfName,
          nodeId: node.id,
          trigger,
          channel: node.type,
          userId: uid,
          userName: profile.userName,
          userEmail: profile.userEmail,
          userPhone: profile.userPhone,
          status: res.success ? 'sent' : 'failed',
          ...(res.generatedCouponCode ? { generatedCouponCode: res.generatedCouponCode } : {}),
          ...(typeof res.discountPercent === 'number'
            ? { discountPercent: res.discountPercent }
            : {}),
          ...(res.message && !res.success ? { errorMessage: res.message } : {}),
          runAt: nowIso,
          executedAt: nowIso,
          createdAt: nowIso,
        });

        if (res.success) {
          sentCount += 1;
          details.push(
            `${node.type.toUpperCase()} sent${res.generatedCouponCode ? ` (Coupon: ${res.generatedCouponCode})` : ''}`
          );
        } else {
          failedCount += 1;
          details.push(`${node.type.toUpperCase()} failed: ${res.message || 'Gateway error'}`);
        }
      }
    }
  }

  return { sentCount, cancelledCount, failedCount, channels, details };
}
