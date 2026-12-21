/** Small shared helpers for the history adapters (no WDK, no chain SDKs). */

export async function jsonRpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result as T;
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET ${new URL(url).pathname}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Base58 decode (Bitcoin alphabet). Throws on invalid characters. */
export function base58Decode(s: string): Uint8Array {
  let n = 0n;
  for (const ch of s) {
    const i = B58.indexOf(ch);
    if (i < 0) throw new Error('invalid base58');
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n % 256n));
    n /= 256n;
  }
  for (const ch of s) {
    if (ch !== '1') break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h: string) => Uint8Array.from((h.replace(/^0x/, '').match(/../g) ?? []).map((x) => parseInt(x, 16)));

/** TRON base58check address → 20-byte EVM-style hex (0x…), as TRON's JSON-RPC and logs use. */
export function tronToEvmHex(address: string): string {
  const raw = base58Decode(address); // 0x41 + 20 bytes + 4 checksum
  if (raw.length !== 25 || raw[0] !== 0x41) throw new Error('not a TRON address');
  return '0x' + toHex(raw.slice(1, 21));
}

/** Pad a 20-byte hex address into a 32-byte log topic. */
export const addressTopic = (hex: string) => '0x' + hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');

/** Decimal string (e.g. "0.015" BTC) → minor units, without floating point. */
export function decimalToUnits(value: string | number, decimals: number): bigint {
  const s = typeof value === 'number' ? value.toFixed(decimals) : value;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole + frac.padEnd(decimals, '0').slice(0, decimals));
}

/** Run promises with a small concurrency limit (public RPCs rate-limit bursts). */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}
