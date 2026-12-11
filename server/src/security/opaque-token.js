import { createHash, randomBytes } from 'node:crypto';

export function newOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function opaqueTokenDigest(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.toString('base64url') !== token) return null;
  return createHash('sha256').update(bytes).digest('hex');
}
