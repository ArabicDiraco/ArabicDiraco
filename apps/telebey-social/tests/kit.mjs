import { createHash, createHmac, generateKeyPairSync, randomBytes, sign as cryptoSign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What every test needs: made up secrets, a folder of its own, both doors, and the way each platform signs. No real token in here. */

const pair = generateKeyPairSync('ed25519');
export const SECRETS = {
  ADMIN_API_TOKEN: 'test_admin_token_that_is_long_enough_1234',
  META_APP_SECRET: 'test_meta_secret',
  THREADS_APP_SECRET: 'test_threads_secret',
  META_VERIFY_TOKEN: 'test_meta_verify',
  WHATSAPP_VERIFY_TOKEN: 'test_wa_verify',
  TELEGRAM_WEBHOOK_SECRET: 'test_tg_secret',
  DISCORD_PUBLIC_KEY: pair.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex'),
  X_API_CONSUMER_SECRET: 'test_x_secret',
  TIKTOK_CLIENT_SECRET: 'test_tt_secret',
  LINKEDIN_CLIENT_SECRET: 'test_li_secret',
  REDDIT_WEBHOOK_SECRET: 'test_rd_secret',
  SLACK_SIGNING_SECRET: 'test_slack_secret',
  SLACK_ALLOWED_USERS: 'U0FINANCE, U0FOUNDER'
};
/** What makes the platforms ready to send, for the tests that look at what goes out. */
export const TOKENS = {
  META_PAGE_ACCESS_TOKEN: 'page-token', INSTAGRAM_BUSINESS_ACCOUNT_ID: 'ig-telebey', FACEBOOK_PAGE_ID: 'fb-telebey',
  THREADS_ACCESS_TOKEN: 'threads-token', THREADS_USER_ID: 'th-telebey',
  WHATSAPP_ACCESS_TOKEN: 'wa-token', WHATSAPP_PHONE_NUMBER_ID: '55500',
  TELEGRAM_BOT_TOKEN: '123:tg-token', DISCORD_BOT_TOKEN: 'dc-token', DISCORD_APPLICATION_ID: 'dc-app',
  X_API_CONSUMER_KEY: 'x-key', X_ACCESS_TOKEN: 'x-token', X_ACCESS_TOKEN_SECRET: 'x-token-secret',
  LINKEDIN_ACCESS_TOKEN: 'li-token', LINKEDIN_ORGANIZATION_URN: 'urn:li:organization:77',
  YOUTUBE_CHANNEL_ID: 'UC-telebey', YOUTUBE_API_KEY: 'yt-key', YOUTUBE_CLIENT_ID: 'yt-client', YOUTUBE_CLIENT_SECRET: 'yt-secret', YOUTUBE_REFRESH_TOKEN: 'yt-refresh',
  SLACK_BOT_TOKEN: 'slack-token', SLACK_CHANNEL_CUSTOMER_SUPPORT: 'C-SUPPORT', SLACK_CHANNEL_CUSTOMER_ESCALATIONS: 'C-ESCALATIONS', SLACK_CHANNEL_FINANCE: 'C-FINANCE', SLACK_CHANNEL_NETWORK_INCIDENTS: 'C-NETWORK'
};

export function ownFolder(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'telebey-social-test-'));
  Object.assign(process.env, SECRETS, { TEST_MODE: 'true', REQUIRE_APPROVAL: 'false', AWS_REGION: 'ap-southeast-1', DATA_KEY: randomBytes(32).toString('base64'), SOCIAL_DB_PATH: join(dir, 'test.sqlite'), BACKUP_DIR: join(dir, 'backups') }, env);
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

const hex = (secret, data) => createHmac('sha256', secret).update(data).digest('hex');
const seconds = () => Math.floor(Date.now() / 1000);

/** The headers each platform would send with this body. */
export const signed = {
  meta: (raw, secret = SECRETS.META_APP_SECRET) => ({ 'x-hub-signature-256': `sha256=${hex(secret, raw)}` }),
  telegram: () => ({ 'x-telegram-bot-api-secret-token': SECRETS.TELEGRAM_WEBHOOK_SECRET }),
  discord: (raw, at = seconds()) => ({ 'x-signature-ed25519': cryptoSign(null, Buffer.from(`${at}${raw}`), pair.privateKey).toString('hex'), 'x-signature-timestamp': String(at) }),
  x: (raw) => ({ 'x-twitter-webhooks-signature': `sha256=${createHmac('sha256', SECRETS.X_API_CONSUMER_SECRET).update(raw).digest('base64')}` }),
  tiktok: (raw, at = seconds()) => ({ 'tiktok-signature': `t=${at},s=${hex(SECRETS.TIKTOK_CLIENT_SECRET, `${at}.${raw}`)}` }),
  reddit: (raw, at = seconds()) => ({ 'x-telebey-reddit-signature': `t=${at},s=${hex(SECRETS.REDDIT_WEBHOOK_SECRET, `${at}.${raw}`)}` }),
  linkedin: (raw) => ({ 'x-li-signature': hex(SECRETS.LINKEDIN_CLIENT_SECRET, `hmacsha256=${raw}`) }),
  slack: (raw, at = seconds()) => ({ 'x-slack-request-timestamp': String(at), 'x-slack-signature': `v0=${hex(SECRETS.SLACK_SIGNING_SECRET, `v0:${at}:${raw}`)}` })
};

/** What Admin sends along. The same as `askChatbot` there. */
export function adminHeaders(method, path, body = '', { who = 'Sara', secret = SECRETS.ADMIN_API_TOKEN, time = Date.now(), once = randomBytes(16).toString('base64url') } = {}) {
  const name = encodeURIComponent(who);
  const what = ['v1', time, once, method, path, name, createHash('sha256').update(body).digest('base64url')].join('\n');
  return { 'x-telebey-who': name, 'x-telebey-link': `v1.${time}.${once}.${createHmac('sha256', secret).update(what).digest('base64url')}` };
}

const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
/** Both doors, and short ways to ask them something. */
export async function openDoors({ createSocialServer, createAdminServer }) {
  const servers = [createSocialServer(), createAdminServer()];
  const [base, adminBase] = await Promise.all(servers.map(listen));
  const read = async (res) => {
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* plain text */ }
    return { status: res.status, text, json, headers: res.headers };
  };
  return {
    base, adminBase,
    get: async (path, headers = {}) => read(await fetch(base + path, { headers })),
    post: async (path, body, sign, headers = {}) => {
      const raw = typeof body === 'string' ? body : JSON.stringify(body);
      return read(await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(sign ? sign(raw) : {}), ...headers }, body: raw }));
    },
    slack: async (payload, sign = signed.slack) => {
      const raw = new URLSearchParams({ payload: JSON.stringify(payload) }).toString();
      return read(await fetch(`${base}/webhooks/slack/interactions`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...sign(raw) }, body: raw }));
    },
    admin: async (method, path, body, how) => {
      const raw = body === undefined ? '' : JSON.stringify(body);
      return read(await fetch(adminBase + path, { method, headers: { 'content-type': 'application/json', ...adminHeaders(method, path, raw, how) }, ...(raw ? { body: raw } : {}) }));
    },
    close: () => servers.forEach((s) => { s.closeAllConnections(); s.close(); })
  };
}

/** Stands in for the whole internet. `answer` gets every question that would leave this server. */
export function internet(answer = () => ({ body: {} })) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const address = new URL(String(url));
    if (address.hostname === '127.0.0.1') return real(url, options);
    const body = typeof options.body === 'string' ? options.body : '';
    let json = null;
    try { json = JSON.parse(body); } catch { json = Object.fromEntries(new URLSearchParams(body)); }
    const call = { url: address.href, host: address.hostname, path: address.pathname, method: options.method || 'GET', headers: new Headers(options.headers), json };
    calls.push(call);
    const said = (await answer(call)) ?? { body: {} };
    if (said instanceof Error) throw said;
    return new Response(JSON.stringify(said.body ?? {}), { status: said.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { calls, to: (host) => calls.filter((c) => c.host === host), clear: () => calls.splice(0), stop: () => { globalThis.fetch = real; } };
}

export async function until(check, what = 'it', most = 5000) {
  const end = Date.now() + most;
  for (;;) {
    const got = await check();
    if (got) return got;
    if (Date.now() > end) throw new Error(`Waited too long for ${what}.`);
    await new Promise((r) => setTimeout(r, 15));
  }
}
