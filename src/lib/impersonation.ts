import 'server-only';
import crypto from 'crypto';

export const ADMIN_IMPERSONATION_COOKIE = 'admin_impersonation';

export interface ImpersonationCookiePayload {
  adminUid: string;
  adminEmail: string;
  targetUid: string;
  targetName: string;
  exp: number;
}

function getImpersonationSigningKey(): Buffer {
  const seed =
    process.env.CREDENTIALS_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.MONGODB_URI ||
    `emotionview-impersonation-dev-${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'default'}`;

  return crypto
    .createHmac('sha256', Buffer.from(seed, 'utf-8'))
    .update('eMotionView-admin-impersonation-v1')
    .digest();
}

export function signImpersonationPayload(payload: ImpersonationCookiePayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getImpersonationSigningKey())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyImpersonationToken(
  token: string | undefined | null
): ImpersonationCookiePayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getImpersonationSigningKey())
      .update(body)
      .digest('base64url');

    const sigBuf = Buffer.from(sig, 'utf-8');
    const expBuf = Buffer.from(expectedSig, 'utf-8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as ImpersonationCookiePayload;
    if (
      !parsed ||
      typeof parsed.adminUid !== 'string' ||
      !parsed.adminUid ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
