import { createHash, createHmac } from 'node:crypto';
import type { Readable } from 'node:stream';

/** Talks to object storage: S3 itself, Cloudflare R2, MinIO and whatever else speaks the same. Only what we need of it. */

export interface S3 {
  endpoint: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  region: string;
}

/** `prefix`_ENDPOINT, _BUCKET, _ACCESS_KEY, _SECRET_KEY and _REGION, or null when they aren't all there. */
export function s3From(prefix: string): S3 | null {
  const get = (name: string) => process.env[`${prefix}_${name}`]?.trim() ?? '';
  const s3 = { endpoint: get('ENDPOINT').replace(/\/+$/, ''), bucket: get('BUCKET'), accessKey: get('ACCESS_KEY'), secretKey: get('SECRET_KEY'), region: get('REGION') || 'auto' };
  return s3.endpoint && s3.bucket && s3.accessKey && s3.secretKey ? s3 : null;
}

const sha256 = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, data: string): Buffer => createHmac('sha256', key).update(data).digest();
const strict = (text: string): string => encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** A body that doesn't have to fit in memory. Its checksum has to be known beforehand. */
export interface BigBody {
  stream: () => Readable;
  size: number;
  sha256: string;
}

export async function s3Call(
  s3: S3,
  method: 'GET' | 'HEAD' | 'PUT' | 'DELETE',
  key: string,
  { body, headers: extra = {}, query = {} }: { body?: Buffer | BigBody; headers?: Record<string, string>; query?: Record<string, string> } = {}
): Promise<Response> {
  const path = [s3.bucket, ...key.split('/').filter(Boolean)].map(strict).join('/');
  const search = Object.entries(query).map(([k, v]) => `${strict(k)}=${strict(v)}`).sort().join('&');
  const url = new URL(`${s3.endpoint}/${path}${search ? `?${search}` : ''}`);
  const time = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = time.slice(0, 8);
  const big = body && !Buffer.isBuffer(body) ? body : null;
  const payload = big ? big.sha256 : sha256((body as Buffer | undefined) ?? '');

  const headers: Record<string, string> = { ...extra, host: url.host, 'x-amz-content-sha256': payload, 'x-amz-date': time };
  const names = Object.keys(headers).sort();
  const request = [method, url.pathname, search, ...names.map((n) => `${n}:${headers[n].trim()}`), '', names.join(';'), payload].join('\n');
  const scope = `${day}/${s3.region}/s3/aws4_request`;
  const key4 = [s3.region, 's3', 'aws4_request'].reduce<Buffer>((k, part) => hmac(k, part), hmac(`AWS4${s3.secretKey}`, day));
  const signature = createHmac('sha256', key4).update(['AWS4-HMAC-SHA256', time, scope, sha256(request)].join('\n')).digest('hex');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${s3.accessKey}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
  if (big) headers['content-length'] = String(big.size);

  // Only the start of the answer has to be quick. A big file may take as long as the connection does.
  const stop = new AbortController();
  const patience = body ? 120_000 + Math.ceil((big?.size ?? (body as Buffer).length) / 250) : 30_000;
  const timer = setTimeout(() => stop.abort(), patience);
  try {
    return await fetch(url, {
      method, headers, signal: stop.signal, redirect: 'error',
      ...(big ? { body: big.stream() as unknown as BodyInit, duplex: 'half' } : { body: body ? new Uint8Array(body as Buffer) : undefined })
    } as RequestInit);
  } finally {
    clearTimeout(timer);
  }
}

/** What the storage itself says went wrong, without the rest of its XML. */
export async function s3Problem(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  return `${res.status} ${/<Code>([\w.]+)<\/Code>/.exec(text)?.[1] ?? ''}`.trim();
}
