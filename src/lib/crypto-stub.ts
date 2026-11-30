/**
 * Client-side stub for crypto.ts.
 * On the browser, credential encryption/decryption is never needed —
 * all sensitive operations run in API routes or server components.
 * This module satisfies webpack's static import analysis without
 * pulling in `node:crypto`.
 */

export function isEncryptedSecret(_value: unknown): _value is string {
  return false;
}

export function isMaskedSecret(_value: unknown): boolean {
  return false;
}

export function encryptSecret(_plaintext: string): string {
  throw new Error('encryptSecret is not available on the client');
}

export function decryptSecret(value: unknown): string {
  if (typeof value === 'string') return value;
  return '';
}

export function maskSecret(_value: unknown): string {
  return '';
}

export function maskMongoUri(_value: unknown): string {
  return '';
}

export function resolveAndEncryptSecret(_incoming: unknown, _existingEncrypted?: unknown): string {
  throw new Error('resolveAndEncryptSecret is not available on the client');
}

export function encryptSettingsPayload(
  _collection: string,
  _docId: string,
  incoming: Record<string, any>,
  _existing?: Record<string, any> | null
): Record<string, any> {
  return incoming;
}

export function maskAdminSettingsDoc(
  _collection: string,
  _docId: string,
  doc: Record<string, any>
): Record<string, any> {
  return doc;
}

export function signHmacToken(_payload: Record<string, any>): string {
  throw new Error('signHmacToken is not available on the client');
}

export function verifyHmacToken<T = Record<string, any>>(_token: string): T | null {
  return null;
}
