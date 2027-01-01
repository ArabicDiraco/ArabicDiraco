import { createHash, createHmac, createPublicKey, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';

/** Older than this and it could be somebody who sends an old message again. */
const FRESH_SECONDS = 300;

const secretOf = (value) => String(value || '').trim();
const hmac = (secret, data, as, how = 'sha256') => createHmac(how, secret).update(data).digest(as);
function same(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
const isFresh = (seconds) => /^\d{9,11}$/.test(String(seconds)) && Math.abs(Date.now() / 1000 - Number(seconds)) <= FRESH_SECONDS;

/** Meta (Instagram, Facebook, WhatsApp, Threads): X-Hub-Signature-256. Threads can have a secret of its own. */
export function verifyMetaSignature(rawBody, header, ...secrets) {
  const own = secrets.length ? secrets : [process.env.META_APP_SECRET, process.env.THREADS_APP_SECRET];
  return own.map(secretOf).filter(Boolean).some((secret) => same(String(header || '').trim(), `sha256=${hmac(secret, rawBody, 'hex')}`));
}

/** What Meta asks when somebody fills in the webhook address. */
export const verifyMetaToken = (params, ...tokens) =>
  params.get('hub.mode') === 'subscribe' && tokens.map(secretOf).filter(Boolean).some((token) => same(params.get('hub.verify_token'), token));

/** Telegram: X-Telegram-Bot-Api-Secret-Token */
export const verifyTelegramSecret = (header, secret = process.env.TELEGRAM_WEBHOOK_SECRET) => secretOf(secret) !== '' && same(String(header || '').trim(), secretOf(secret));

/** Discord: X-Signature-Ed25519 and X-Signature-Timestamp */
export function verifyDiscordSignature(rawBody, signatureHex, timestamp, publicKeyHex = process.env.DISCORD_PUBLIC_KEY) {
  const rawKey = Buffer.from(secretOf(publicKeyHex), 'hex');
  if (rawKey.length !== 32 || !signatureHex || !isFresh(timestamp)) return false;
  try {
    // The key as Discord shows it, with the 12 bytes in front that say what kind of key it is.
    const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), rawKey]), format: 'der', type: 'spki' });
    return cryptoVerify(null, Buffer.concat([Buffer.from(String(timestamp), 'utf8'), rawBody]), key, Buffer.from(String(signatureHex).trim(), 'hex'));
  } catch {
    return false;
  }
}

/** X: the question it asks every hour, and x-twitter-webhooks-signature */
export function computeXCrcResponse(crcToken, consumerSecret = process.env.X_API_CONSUMER_SECRET) {
  const secret = secretOf(consumerSecret);
  return secret && crcToken ? `sha256=${hmac(secret, String(crcToken).slice(0, 500), 'base64')}` : '';
}
export function verifyXSignature(rawBody, header, consumerSecret = process.env.X_API_CONSUMER_SECRET) {
  const secret = secretOf(consumerSecret);
  return secret !== '' && same(String(header || '').trim(), `sha256=${hmac(secret, rawBody, 'base64')}`);
}

/** TikTok, and a program of your own for Reddit: `t=<seconds>,s=<hex HMAC-SHA256 of "t.body">` */
export function verifyTimedSignature(rawBody, header, secret) {
  const [, t, s] = /^t=(\d{9,11}),s=([0-9a-f]{64})$/i.exec(String(header || '').replace(/\s/g, '')) || [];
  return secretOf(secret) !== '' && isFresh(t) && same(s.toLowerCase(), hmac(secretOf(secret), Buffer.concat([Buffer.from(`${t}.`), rawBody]), 'hex'));
}

/** LinkedIn: X-LI-Signature, and the question it asks when somebody fills in the webhook address and every two hours after that. */
export function verifyLinkedInSignature(rawBody, header, clientSecret = process.env.LINKEDIN_CLIENT_SECRET) {
  const secret = secretOf(clientSecret);
  const given = String(header || '').trim().replace(/^hmacsha256=/i, '');
  return secret !== '' && same(given.toLowerCase(), hmac(secret, Buffer.concat([Buffer.from('hmacsha256='), rawBody]), 'hex'));
}
export function answerLinkedInChallenge(challengeCode, clientSecret = process.env.LINKEDIN_CLIENT_SECRET) {
  const secret = secretOf(clientSecret);
  if (!secret || !/^[\w-]{8,100}$/.test(String(challengeCode || ''))) return null;
  return { challengeCode, challengeResponse: hmac(secret, challengeCode, 'hex') };
}

/** Slack: X-Slack-Signature and X-Slack-Request-Timestamp */
export function verifySlackSignature(rawBody, signature, timestamp, signingSecret = process.env.SLACK_SIGNING_SECRET) {
  const secret = secretOf(signingSecret);
  return secret !== '' && isFresh(timestamp) && same(String(signature || '').trim(), `v0=${hmac(secret, Buffer.concat([Buffer.from(`v0:${timestamp}:`), rawBody]), 'hex')}`);
}

const LASTS = 60_000;
const used = new Map();
const hash = (data) => createHash('sha256').update(data || '').digest('base64url');
export const adminReady = () => secretOf(process.env.ADMIN_API_TOKEN).length >= 32;
/**
 * Admin signs every question with ADMIN_API_TOKEN and everything that is in it, so the secret itself never travels, nobody on the way
 * can change a question, and nobody can ask the same one again. Gives the name of who asks, or null. See askChatbot in Admin.
 */
export function readAdmin({ method, path, headers, body }) {
  const [, time, once, given] = /^v1\.(\d{13})\.([\w-]{22})\.([\w-]{43})$/.exec(String(headers['x-telebey-link'] || '')) || [];
  const who = String(headers['x-telebey-who'] || '');
  const now = Date.now();
  if (!adminReady() || !time || !who || Math.abs(now - Number(time)) > LASTS) return null;
  if (!same(given, hmac(secretOf(process.env.ADMIN_API_TOKEN), ['v1', time, once, method, path, who, hash(body)].join('\n'), 'base64url'))) return null;
  for (const [key, until] of used) if (until < now) used.delete(key);
  if (used.has(once)) return null;
  used.set(once, now + 2 * LASTS);
  try {
    return decodeURIComponent(who).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) || null;
  } catch {
    return null;
  }
}
