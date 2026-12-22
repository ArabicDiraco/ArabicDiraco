import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '$env/dynamic/private';

/** Encrypts and signs small values with SESSION_SECRET (AES-256-GCM), for cookies and tokens. */

function key(): Buffer | null {
  const secret = (env.SESSION_SECRET || process.env.SESSION_SECRET || '').trim();
  return secret.length >= 32 ? createHash('sha256').update(secret).digest() : null;
}

export function sealingConfigured(): boolean {
  return key() !== null;
}

export function seal(data: unknown): string {
  const k = key();
  if (!k) throw new Error('SESSION_SECRET is not configured (at least 32 characters).');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** The sealed value, or null when it was changed, cut off or made with another secret. */
export function unseal(value: string): Record<string, unknown> | null {
  const k = key();
  if (!k) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length <= 28) return null;
    const decipher = createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}
