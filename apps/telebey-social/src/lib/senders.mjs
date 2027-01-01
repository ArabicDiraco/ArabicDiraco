import { createHmac, randomBytes } from 'node:crypto';
import { youtubeToken } from './youtube.mjs';

/**
 * Sends an answer through the official address of each platform. Every answer here is one of:
 *   { ok: true }                 it is there
 *   { ok: false }                it isn't there, for sure, with the reason
 *   { ok: false, again: true }   it isn't there, and a bit later it may work
 *   { ok: false, unsure: true }  nobody knows: the platform didn't answer in time, or broke off
 * With TEST_MODE on nothing goes out, and that is how it is until somebody sets TEST_MODE=false.
 */

const TIMEOUT_MS = 10_000;
const NAMES = { instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', whatsapp: 'WhatsApp', telegram: 'Telegram', discord: 'Discord', x: 'X', tiktok: 'TikTok', reddit: 'Reddit', linkedin: 'LinkedIn', youtube: 'YouTube' };
export const platformName = (platform) => NAMES[platform] || platform;

export const isTestMode = () => process.env.TEST_MODE !== 'false';

const setting = (name) => (process.env[name] || '').trim();
const missing = (...names) => {
  const without = names.filter((n) => !setting(n));
  return without.length ? { ok: false, detail: `Not connected yet: set ${without.join(', ')}.` } : null;
};
/** Meta keeps each version for two years. */
const graph = () => `https://graph.facebook.com/${/^v\d+\.\d+$/.test(setting('META_GRAPH_VERSION')) ? setting('META_GRAPH_VERSION') : 'v24.0'}`;

const NEVER_LEFT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
const reasonIn = (data) => {
  const e = data?.error ?? data?.errors?.[0] ?? data;
  return String((typeof e === 'string' ? e : e?.message || e?.detail || e?.title || e?.description || data?.description || data?.detail || data?.message) || '').slice(0, 200);
};
export async function call(platform, url, options) {
  const name = platformName(platform);
  let res;
  let data = null;
  try {
    res = await fetch(url, { method: 'POST', redirect: 'error', ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
    data = await res.json().catch(() => null);
  } catch (err) {
    if (res?.ok) return { ok: true, detail: `HTTP ${res.status}`, data: null };
    const sure = NEVER_LEFT.has(err?.cause?.code);
    return { ok: false, unsure: !sure, again: sure, detail: sure ? `${name} can’t be reached right now.` : `${name} didn’t answer in time.` };
  }
  if (res.ok) return { ok: true, detail: `HTTP ${res.status}`, data };
  const said = reasonIn(data);
  return { ok: false, again: res.status === 429, unsure: res.status >= 500, detail: `${name} said no (HTTP ${res.status})${said ? `: ${said}` : '.'}` };
}
const json = (body, headers) => ({ headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const bearer = (name) => ({ authorization: `Bearer ${setting(name)}` });

const SENDERS = {
  instagram: (msg, text) => missing('META_PAGE_ACCESS_TOKEN') ?? (msg.kind === 'comment'
    ? call('instagram', `${graph()}/${encodeURIComponent(msg.threadId)}/replies`, json({ message: text }, bearer('META_PAGE_ACCESS_TOKEN')))
    : call('instagram', `${graph()}/me/messages`, json({ recipient: { id: msg.senderId }, message: { text } }, bearer('META_PAGE_ACCESS_TOKEN')))),

  facebook: (msg, text) => missing('META_PAGE_ACCESS_TOKEN') ?? (msg.kind === 'comment'
    ? call('facebook', `${graph()}/${encodeURIComponent(msg.threadId)}/comments`, json({ message: text }, bearer('META_PAGE_ACCESS_TOKEN')))
    : call('facebook', `${graph()}/me/messages`, json({ recipient: { id: msg.senderId }, messaging_type: 'RESPONSE', message: { text } }, bearer('META_PAGE_ACCESS_TOKEN')))),

  // Two steps: first it is made ready, and only the second one puts it there.
  threads: async (msg, text) => {
    const no = missing('THREADS_ACCESS_TOKEN', 'THREADS_USER_ID');
    if (no) return no;
    const base = `https://graph.threads.net/v1.0/${encodeURIComponent(setting('THREADS_USER_ID'))}`;
    const form = (values) => ({ headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...values, access_token: setting('THREADS_ACCESS_TOKEN') }).toString() });
    const ready = await call('threads', `${base}/threads`, form({ media_type: 'TEXT', text, reply_to_id: msg.threadId }));
    if (!ready.ok) return { ...ready, unsure: false };
    if (!ready.data?.id) return { ok: false, detail: 'Threads gave no number for this answer.' };
    return call('threads', `${base}/threads_publish`, form({ creation_id: String(ready.data.id) }));
  },

  whatsapp: (msg, text) => missing('WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID') ??
    call('whatsapp', `${graph()}/${encodeURIComponent(setting('WHATSAPP_PHONE_NUMBER_ID'))}/messages`, json(
      { messaging_product: 'whatsapp', recipient_type: 'individual', ...(/^\d+$/.test(msg.senderId) ? { to: msg.senderId } : { recipient: msg.senderId }), type: 'text', text: { body: text, preview_url: false } },
      bearer('WHATSAPP_ACCESS_TOKEN')
    )),

  telegram: (msg, text) => missing('TELEGRAM_BOT_TOKEN') ?? call('telegram', `https://api.telegram.org/bot${setting('TELEGRAM_BOT_TOKEN')}/sendMessage`, json({ chat_id: msg.threadId, text })),

  discord: (msg, text) => missing('DISCORD_BOT_TOKEN') ??
    call('discord', `https://discord.com/api/v10/channels/${encodeURIComponent(msg.threadId)}/messages`, json({ content: text, allowed_mentions: { parse: [] } }, { authorization: `Bot ${setting('DISCORD_BOT_TOKEN')}` })),

  // X only lets an account itself write, so the key of the program alone (a bearer token) isn't enough.
  x: (msg, text) => {
    const no = missing('X_API_CONSUMER_KEY', 'X_API_CONSUMER_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_TOKEN_SECRET');
    if (no) return no;
    const url = msg.kind === 'dm' ? `https://api.x.com/2/dm_conversations/with/${encodeURIComponent(msg.senderId)}/messages` : 'https://api.x.com/2/tweets';
    return call('x', url, json(msg.kind === 'dm' ? { text } : { text, reply: { in_reply_to_tweet_id: msg.threadId } }, { authorization: signForX('POST', url) }));
  },

  linkedin: (msg, text) => {
    const no = missing('LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_ORGANIZATION_URN');
    if (no) return no;
    // urn:li:comment:(urn:li:activity:1,2) is comment 2 under activity 1.
    const [, post] = /^urn:li:comment:\((.+),[^,]+\)$/.exec(msg.threadId) || [];
    if (!post) return { ok: false, detail: 'LinkedIn didn’t say which comment this was.' };
    return call('linkedin', `https://api.linkedin.com/rest/socialActions/${encodeURIComponent(msg.threadId)}/comments`, json(
      { actor: setting('LINKEDIN_ORGANIZATION_URN'), object: post, parentComment: msg.threadId, message: { text } },
      { ...bearer('LINKEDIN_ACCESS_TOKEN'), 'LinkedIn-Version': /^\d{6}$/.test(setting('LINKEDIN_VERSION')) ? setting('LINKEDIN_VERSION') : '202610', 'X-Restli-Protocol-Version': '2.0.0' }
    ));
  },

  youtube: async (msg, text) => {
    const no = missing('YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN');
    if (no) return no;
    const got = await youtubeToken(call);
    return got.ok ? call('youtube', 'https://www.googleapis.com/youtube/v3/comments?part=snippet', json({ snippet: { parentId: msg.threadId, textOriginal: text } }, { authorization: `Bearer ${got.token}` })) : got;
  }
};

/** OAuth 1.0a: what is in the body doesn't count for JSON. */
export function signForX(method, url, { nonce = randomBytes(16).toString('hex'), time = Math.floor(Date.now() / 1000) } = {}) {
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const params = {
    oauth_consumer_key: setting('X_API_CONSUMER_KEY'), oauth_nonce: nonce, oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(time), oauth_token: setting('X_ACCESS_TOKEN'), oauth_version: '1.0'
  };
  const all = Object.keys(params).sort().map((k) => `${enc(k)}=${enc(params[k])}`).join('&');
  const signature = createHmac('sha1', `${enc(setting('X_API_CONSUMER_SECRET'))}&${enc(setting('X_ACCESS_TOKEN_SECRET'))}`).update([method, enc(url), enc(all)].join('&')).digest('base64');
  return `OAuth ${Object.entries({ ...params, oauth_signature: signature }).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ')}`;
}

export async function sendPlatformReply(msg, replyText) {
  const send = SENDERS[msg.platform];
  if (!send) return { ok: false, detail: `${platformName(msg.platform)} doesn’t let a program answer. Answer there yourself.` };
  if (!String(replyText || '').trim()) return { ok: false, detail: 'There is nothing to send.' };
  if (isTestMode()) return { ok: true, testMode: true, detail: `Test: nothing went to ${platformName(msg.platform)}.` };
  const { data: _data, ...result } = await send(msg, replyText);
  return result;
}
