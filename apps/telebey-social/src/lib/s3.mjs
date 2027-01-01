import { createHash, createHmac } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { Readable } from 'node:stream';

/**
 * Puts a file in a bucket and gets one back, with nothing but Node. The keys are AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY, or else
 * the role of the EC2 server itself. Only s3:PutObject is needed to make copies: without the right to delete, somebody who breaks into
 * this server can't throw the copies away.
 */

const setting = (name) => (process.env[name] || '').trim();
const hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

let role = { until: 0 };
async function keys() {
  if (setting('AWS_ACCESS_KEY_ID')) return { id: setting('AWS_ACCESS_KEY_ID'), secret: setting('AWS_SECRET_ACCESS_KEY'), token: setting('AWS_SESSION_TOKEN') };
  if (role.until > Date.now()) return role;
  const ask = async (path, options) => {
    const res = await fetch(`http://169.254.169.254/latest/${path}`, { ...options, signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (!res?.ok) throw new Error('No keys for S3. Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY, or give this server a role.');
    return res.text();
  };
  const pass = await ask('api/token', { method: 'PUT', headers: { 'x-aws-ec2-metadata-token-ttl-seconds': '60' } });
  const headers = { 'x-aws-ec2-metadata-token': pass };
  const name = (await ask('meta-data/iam/security-credentials/', { headers })).split('\n')[0].trim();
  const got = JSON.parse(await ask(`meta-data/iam/security-credentials/${encodeURIComponent(name)}`, { headers }));
  role = { id: got.AccessKeyId, secret: got.SecretAccessKey, token: got.Token, until: Date.parse(got.Expiration) - 300_000 };
  return role;
}

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

async function ask(method, { bucket, region }, name, sha256, options = {}) {
  const { id, secret, token } = await keys();
  // With an own endpoint, for a test or another company than Amazon, the bucket is the first part of the path.
  const base = setting('S3_ENDPOINT') ? new URL(`${setting('S3_ENDPOINT').replace(/\/+$/, '')}/${bucket}`) : new URL(`https://${bucket}.s3.${region}.amazonaws.com`);
  if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('S3_ENDPOINT must start with https://.');
  const url = new URL(`${base.pathname.replace(/\/$/, '')}/${name.split('/').map(enc).join('/')}`, base);
  const time = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const day = time.slice(0, 8);
  const headers = { host: url.host, 'x-amz-content-sha256': sha256, 'x-amz-date': time, ...(token ? { 'x-amz-security-token': token } : {}) };
  const names = Object.keys(headers).sort();
  const request = [method, url.pathname, '', ...names.map((n) => `${n}:${headers[n]}`), '', names.join(';'), sha256].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const key = ['aws4_request'].reduce(hmac, ['s3'].reduce(hmac, hmac(hmac(`AWS4${secret}`, day), region)));
  const signature = createHmac('sha256', key).update(['AWS4-HMAC-SHA256', time, scope, hex(request)].join('\n')).digest('hex');
  const { host: _host, ...rest } = headers;
  const res = await fetch(url, {
    method,
    headers: { ...rest, ...options.headers, authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` },
    body: options.body,
    duplex: options.body ? 'half' : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(10 * 60_000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${/<Code>(\w+)<\/Code>/.exec(await res.text())?.[1] || ''}`.trim());
  return res;
}

/** S3 checks `sha256` itself while it comes in, so a copy that isn't exactly the same doesn't get in. */
export async function putFile(place, name, file, sha256) {
  const body = Readable.toWeb(createReadStream(file));
  await ask('PUT', place, name, sha256, { body, headers: { 'content-length': String(statSync(file).size), 'content-type': 'application/octet-stream' } });
}
export const getFile = async (place, name) => Readable.fromWeb((await ask('GET', place, name, hex(''))).body);
