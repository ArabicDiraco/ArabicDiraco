import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { getDb, getVerifiedStats, initDb, listApprovals, listMessages } from './lib/db.mjs';
import { loadAccountsConfig, loadPromptConfig } from './lib/ai.mjs';
import { backupStatus, makeBackup } from './lib/backup.mjs';
import { drainQueueNow, ingestInboundMessage, startQueueWorker, stopQueueWorker } from './lib/queue.mjs';
import {
  parseDiscordInteraction,
  parseLinkedInWebhook,
  parseMetaWebhook,
  parseOfficialSocialWebhook,
  parseTelegramWebhook,
  parseWhatsAppWebhook,
  parseXWebhook
} from './lib/parsers.mjs';
import {
  adminReady,
  answerLinkedInChallenge,
  computeXCrcResponse,
  readAdmin,
  verifyDiscordSignature,
  verifyLinkedInSignature,
  verifyMetaSignature,
  verifyMetaToken,
  verifySlackSignature,
  verifyTelegramSecret,
  verifyTimedSignature,
  verifyXSignature
} from './lib/security.mjs';
import { applyApprovalDecision, handleSlackInteractivePayload, slackConfigSummary } from './lib/slack.mjs';
import { isTestMode } from './lib/senders.mjs';

/**
 * Two doors. The public one is for the platforms: it only takes what they signed, and shows nothing. The private one is for Admin, on a
 * port of its own that never goes through the public proxy: what customers wrote, and the buttons to answer them, are only there.
 */

const MAX_BODY_BYTES = 1_048_576;
const setting = (name) => (process.env[name] || '').trim();
class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Stops reading when it gets too big, whatever it said it would be. */
function readBody(req, most = MAX_BODY_BYTES) {
  if (Number(req.headers['content-length'] || 0) > most) throw new Refused(413, 'Payload too large.');
  return new Promise((done, stop) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total <= most) return chunks.push(chunk);
      chunks.length = 0;
      stop(new Refused(413, 'Payload too large.'));
    });
    req.on('end', () => done(Buffer.concat(chunks)));
    req.on('error', stop);
    req.on('aborted', () => stop(new Refused(400, 'Cut off.')));
  });
}

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; sandbox" };
function send(res, status, data) {
  const isText = typeof data === 'string';
  res.writeHead(status, { ...HEADERS, 'content-type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', ...(status === 413 ? { connection: 'close' } : {}) });
  res.end(isText ? data : JSON.stringify(data));
}
function readJson(raw) {
  try {
    const value = JSON.parse(raw.toString('utf8'));
    if (value && typeof value === 'object') return value;
  } catch { /* below */ }
  throw new Refused(400, 'Invalid JSON.');
}

/** Who is asking. Only the header that the proxy in front fills in counts: visitors can make up every other one. */
function addressOf(req) {
  const name = setting('ADDRESS_HEADER').toLowerCase();
  const told = name ? String(req.headers[name] || '').split(',') : [];
  return ((name === 'x-forwarded-for' ? told.at(-1) : told[0]) || req.socket.remoteAddress || '').trim().replace(/^::ffff:/i, '').slice(0, 64);
}

const TEN_MINUTES = 600_000;
const strikes = new Map();
/** Somebody who keeps coming with a wrong signature isn't a platform. Every one is a line in the log, for the guard in front to act on. */
function strike(req, path) {
  const now = Date.now();
  const address = addressOf(req);
  for (const [a, s] of strikes) if (s.until < now) strikes.delete(a);
  const s = strikes.get(address) || { n: 0, until: now + TEN_MINUTES };
  strikes.set(address, { n: s.n + 1, until: now + TEN_MINUTES });
  console.log(JSON.stringify({ log: 'telebey-social', what: 'wrong-signature', at: new Date().toISOString(), path, address }));
}
const isOut = (req) => (strikes.get(addressOf(req))?.n || 0) >= 30 && strikes.get(addressOf(req)).until > Date.now();

/** Each platform: what has to be right before the rest is read, and what is in it. `ask` answers what it asks when the address is filled in. */
const PLATFORMS = {
  '/webhooks/meta': {
    ask: (q) => verifyMetaToken(q, process.env.META_VERIFY_TOKEN) && (q.get('hub.challenge') || '').slice(0, 200),
    signed: (raw, h) => verifyMetaSignature(raw, h['x-hub-signature-256']),
    needs: 'x-hub-signature-256',
    read: parseMetaWebhook
  },
  '/webhooks/whatsapp': {
    ask: (q) => verifyMetaToken(q, process.env.WHATSAPP_VERIFY_TOKEN, process.env.META_VERIFY_TOKEN) && (q.get('hub.challenge') || '').slice(0, 200),
    signed: (raw, h) => verifyMetaSignature(raw, h['x-hub-signature-256'], process.env.META_APP_SECRET),
    needs: 'x-hub-signature-256',
    read: parseWhatsAppWebhook
  },
  '/webhooks/telegram': { signed: (_raw, h) => verifyTelegramSecret(h['x-telegram-bot-api-secret-token']), needs: 'x-telegram-bot-api-secret-token', read: parseTelegramWebhook },
  '/webhooks/discord': {
    signed: (raw, h) => verifyDiscordSignature(raw, h['x-signature-ed25519'], h['x-signature-timestamp']),
    needs: 'x-signature-ed25519',
    read: parseDiscordInteraction,
    // Discord wants an answer on the spot. The real one comes after it. Type 1 is Discord checking whether this works.
    answer: (body) => (body.type === 1 ? { type: 1 } : { type: 4, data: { content: 'Thanks for your message. Telebey answers here as soon as possible.', allowed_mentions: { parse: [] } } })
  },
  '/webhooks/x': {
    ask: (q) => { const token = computeXCrcResponse(q.get('crc_token')); return token && { response_token: token }; },
    signed: (raw, h) => verifyXSignature(raw, h['x-twitter-webhooks-signature']),
    needs: 'x-twitter-webhooks-signature',
    read: parseXWebhook
  },
  '/webhooks/linkedin': {
    ask: (q) => answerLinkedInChallenge(q.get('challengeCode')),
    signed: (raw, h) => verifyLinkedInSignature(raw, h['x-li-signature']),
    needs: 'x-li-signature',
    read: parseLinkedInWebhook
  },
  // These two have no official way to tell a program about new comments. A program of your own can pass them on here.
  '/webhooks/tiktok': { signed: (raw, h) => verifyTimedSignature(raw, h['tiktok-signature'], process.env.TIKTOK_CLIENT_SECRET), needs: 'tiktok-signature', read: (body) => parseOfficialSocialWebhook('tiktok', body) },
  '/webhooks/reddit': { signed: (raw, h) => verifyTimedSignature(raw, h['x-telebey-reddit-signature'], process.env.REDDIT_WEBHOOK_SECRET), needs: 'x-telebey-reddit-signature', read: (body) => parseOfficialSocialWebhook('reddit', body) }
};

async function answerPublic(req, res, method, path, query) {
  if (path === '/health' && (method === 'GET' || method === 'HEAD')) {
    getDb().prepare('SELECT 1').get();
    return send(res, 200, { ok: true });
  }
  if (isOut(req)) throw new Refused(429, 'Too many wrong requests.');

  if (path === '/webhooks/slack/interactions' && method === 'POST') {
    const raw = req.headers['x-slack-signature'] ? await readBody(req) : Buffer.alloc(0);
    if (!verifySlackSignature(raw, req.headers['x-slack-signature'], req.headers['x-slack-request-timestamp'])) {
      strike(req, path);
      throw new Refused(401, 'Wrong signature.');
    }
    const { answer, work } = handleSlackInteractivePayload(readJson(Buffer.from(new URLSearchParams(raw.toString('utf8')).get('payload') || '')));
    send(res, 200, answer || '');
    return work?.();
  }

  const platform = Object.hasOwn(PLATFORMS, path) ? PLATFORMS[path] : null;
  if (platform?.ask && method === 'GET') {
    const answer = platform.ask(query);
    if (answer) return send(res, 200, answer);
    strike(req, path);
    throw new Refused(403, 'Not the right question.');
  }
  if (platform && method === 'POST') {
    // Without a signature there is no reason to read the rest.
    const raw = req.headers[platform.needs] ? await readBody(req) : Buffer.alloc(0);
    if (!platform.signed(raw, req.headers)) {
      strike(req, path);
      throw new Refused(401, 'Wrong signature.');
    }
    const body = readJson(raw);
    platform.read(body).forEach(ingestInboundMessage);
    return send(res, 200, platform.answer?.(body) || { ok: true });
  }
  throw new Refused(platform ? 405 : 404, platform ? 'Method not allowed.' : 'Not found.');
}

function overview() {
  const accounts = loadAccountsConfig();
  const base = (setting('PUBLIC_WEBHOOK_BASE_URL') || 'https://social.telebey.com').replace(/\/+$/, '');
  return {
    region: setting('AWS_REGION') || 'ap-southeast-1',
    testMode: isTestMode(),
    requireApprovalAlways: process.env.REQUIRE_APPROVAL === 'true',
    publicWebhookBaseUrl: base,
    company: accounts.company,
    website: accounts.website,
    email: accounts.email,
    launchStatus: accounts.launchStatus,
    hardRules: loadPromptConfig().hardRules,
    slack: slackConfigSummary(),
    accounts: accounts.accounts.map((a) => ({
      ...a,
      webhookUrl: a.webhookPath ? `${base}${a.webhookPath}` : null,
      missingEnv: a.requiredEnv.filter((name) => !setting(name)),
      configured: a.requiredEnv.length > 0 && a.requiredEnv.every((name) => setting(name))
    })),
    stats: getVerifiedStats(),
    backup: backupStatus(),
    ownKey: setting('DATA_KEY') !== '' || setting('DATA_KEY_FILE') !== '',
    approvals: listApprovals(50),
    messages: listMessages(80)
  };
}

async function answerAdmin(req, res, method, path, url) {
  if (path === '/health' && method === 'GET') return send(res, 200, { ok: true });
  const raw = method === 'POST' ? await readBody(req, 64 * 1024) : Buffer.alloc(0);
  const who = readAdmin({ method, path: url.pathname + url.search, headers: req.headers, body: raw });
  if (!who) {
    strike(req, path);
    throw new Refused(401, 'Only Admin can ask this.');
  }
  if (method === 'GET' && path === '/api/admin/overview') return send(res, 200, overview());

  const [, approvalId] = /^\/api\/admin\/approvals\/([\w-]{1,64})$/.exec(path) || [];
  if (method === 'POST' && approvalId) {
    const body = readJson(raw);
    if (!['approve', 'edit', 'reject'].includes(body.action)) throw new Refused(400, 'Action must be approve, edit, or reject.');
    const result = await applyApprovalDecision(approvalId, { action: body.action, actor: `admin:${who}`, editedReply: typeof body.editedReply === 'string' ? body.editedReply : '' });
    return result.error ? send(res, result.statusCode, { error: result.error }) : send(res, 200, result);
  }
  if (method === 'POST' && path === '/api/admin/backup') {
    const { file, bytes, messages } = await makeBackup();
    return send(res, 200, { ok: true, backupFile: file, bytes, messages });
  }
  if (method === 'POST' && path === '/api/admin/drain') return send(res, 200, { ok: true, processed: await drainQueueNow() });
  throw new Refused(404, 'Not found.');
}

function serve(answer) {
  initDb();
  const server = http.createServer({ requestTimeout: 20_000, headersTimeout: 10_000, maxHeaderSize: 16 * 1024 }, async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      await answer(req, res, String(req.method), url.pathname.replace(/(.)\/+$/, '$1'), answer === answerAdmin ? url : url.searchParams);
    } catch (err) {
      if (!(err instanceof Refused)) console.error('[telebey-social]', err instanceof Error ? err.message : err);
      if (res.headersSent) return;
      send(res, err instanceof Refused ? err.status : 500, { error: err instanceof Refused ? err.message : 'Internal server error.' });
      req.resume();
    }
  });
  server.maxRequestsPerSocket = 1000;
  return server;
}
/** For the platforms, through the public proxy. */
export const createSocialServer = () => serve(answerPublic);
/** For Admin only. Never through the public proxy. */
export const createAdminServer = () => serve(answerAdmin);

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  process.umask(0o077);
  const host = setting('HOST') || '0.0.0.0';
  const port = Number(process.env.PORT || 3008);
  const adminHost = setting('ADMIN_HOST') || '127.0.0.1';
  const adminPort = Number(process.env.ADMIN_PORT || 3009);
  const doors = [createSocialServer(), createAdminServer()];
  startQueueWorker(400);
  doors[0].listen(port, host, () => console.log(`[telebey-social] For the platforms: http://${host}:${port} (testMode=${isTestMode()})`));
  doors[1].listen(adminPort, adminHost, () => console.log(`[telebey-social] For Admin only: http://${adminHost}:${adminPort}${adminReady() ? '' : '. Closed: ADMIN_API_TOKEN needs at least 32 characters.'}`));

  const shutdown = () => {
    stopQueueWorker();
    setTimeout(() => process.exit(0), 12_000).unref();
    let open = doors.length;
    doors.forEach((d) => d.close(() => --open || process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
