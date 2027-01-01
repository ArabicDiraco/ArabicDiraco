import { getDb, getVerifiedStats, initDb, listApprovals, listMessages } from '../../src/lib/db.mjs';
import { loadAccountsConfig, loadPromptConfig } from '../../src/lib/ai.mjs';
import { backupStatus, makeBackup } from '../../src/lib/backup.mjs';
import { drainQueueNow, ingestInboundMessage } from '../../src/lib/queue.mjs';
import {
  parseDiscordInteraction,
  parseLinkedInWebhook,
  parseMetaWebhook,
  parseOfficialSocialWebhook,
  parseTelegramWebhook,
  parseWhatsAppWebhook,
  parseXWebhook
} from '../../src/lib/parsers.mjs';
import {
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
} from '../../src/lib/security.mjs';
import { applyApprovalDecision, handleSlackInteractivePayload, slackConfigSummary } from '../../src/lib/slack.mjs';
import { isTestMode } from '../../src/lib/senders.mjs';

const setting = (name) => (process.env[name] || '').trim();
const BASE_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; sandbox"
};

function respond(status, data) {
  const isText = typeof data === 'string';
  return new Response(isText ? data : JSON.stringify(data), {
    status,
    headers: {
      ...BASE_HEADERS,
      'content-type': isText ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8'
    }
  });
}

function parseJson(raw) {
  const value = JSON.parse(raw.toString('utf8'));
  if (!value || typeof value !== 'object') throw new Error('Invalid JSON.');
  return value;
}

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
  '/webhooks/telegram': {
    signed: (_raw, h) => verifyTelegramSecret(h['x-telegram-bot-api-secret-token']),
    needs: 'x-telegram-bot-api-secret-token',
    read: parseTelegramWebhook
  },
  '/webhooks/discord': {
    signed: (raw, h) => verifyDiscordSignature(raw, h['x-signature-ed25519'], h['x-signature-timestamp']),
    needs: 'x-signature-ed25519',
    read: parseDiscordInteraction,
    answer: (body) =>
      body.type === 1
        ? { type: 1 }
        : { type: 4, data: { content: 'Thanks for your message. Telebey answers here as soon as possible.', allowed_mentions: { parse: [] } } }
  },
  '/webhooks/x': {
    ask: (q) => {
      const token = computeXCrcResponse(q.get('crc_token'));
      return token && { response_token: token };
    },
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
  '/webhooks/tiktok': {
    signed: (raw, h) => verifyTimedSignature(raw, h['tiktok-signature'], process.env.TIKTOK_CLIENT_SECRET),
    needs: 'tiktok-signature',
    read: (body) => parseOfficialSocialWebhook('tiktok', body)
  },
  '/webhooks/reddit': {
    signed: (raw, h) => verifyTimedSignature(raw, h['x-telebey-reddit-signature'], process.env.REDDIT_WEBHOOK_SECRET),
    needs: 'x-telebey-reddit-signature',
    read: (body) => parseOfficialSocialWebhook('reddit', body)
  }
};

function overview(baseUrl) {
  const accounts = loadAccountsConfig();
  const base = (setting('PUBLIC_WEBHOOK_BASE_URL') || baseUrl || 'https://telebey-chatbot.netlify.app').replace(/\/+$/, '');
  return {
    region: setting('AWS_REGION') || 'netlify-edge',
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

export default async function handler(request) {
  if (!process.env.SOCIAL_DB_PATH) process.env.SOCIAL_DB_PATH = '/tmp/telebey-social/telebey-social.sqlite';
  if (!process.env.BACKUP_DIR) process.env.BACKUP_DIR = '/tmp/telebey-social/backups';

  try {
    initDb();
    const url = new URL(request.url);
    const path = url.pathname.replace(/(.)\/+$/, '$1');
    const method = request.method.toUpperCase();
    const headers = Object.fromEntries(Array.from(request.headers.entries()).map(([k, v]) => [k.toLowerCase(), v]));

    if (path === '/health' && (method === 'GET' || method === 'HEAD')) {
      getDb().prepare('SELECT 1').get();
      return respond(200, { ok: true, service: 'telebey-social-chatbot', testMode: isTestMode() });
    }

    if (path === '/webhooks/slack/interactions' && method === 'POST') {
      const raw = headers['x-slack-signature'] ? Buffer.from(await request.arrayBuffer()) : Buffer.alloc(0);
      if (!verifySlackSignature(raw, headers['x-slack-signature'], headers['x-slack-request-timestamp'])) {
        return respond(401, { error: 'Wrong signature.' });
      }
      const payloadStr = new URLSearchParams(raw.toString('utf8')).get('payload') || '';
      const { answer, work } = handleSlackInteractivePayload(parseJson(Buffer.from(payloadStr)));
      if (work) await work();
      return respond(200, answer || { ok: true });
    }

    const platform = Object.hasOwn(PLATFORMS, path) ? PLATFORMS[path] : null;
    if (platform) {
      if (platform.ask && method === 'GET') {
        const answer = platform.ask(url.searchParams);
        if (answer) return respond(200, answer);
        return respond(403, { error: 'Not the right question.' });
      }
      if (method === 'POST') {
        const raw = headers[platform.needs] ? Buffer.from(await request.arrayBuffer()) : Buffer.alloc(0);
        if (!platform.signed(raw, headers)) return respond(401, { error: 'Wrong signature.' });
        const body = parseJson(raw);
        platform.read(body).forEach(ingestInboundMessage);
        await drainQueueNow();
        return respond(200, platform.answer?.(body) || { ok: true });
      }
      return respond(405, { error: 'Method not allowed.' });
    }

    if (path.startsWith('/api/admin/')) {
      const raw = method === 'POST' ? Buffer.from(await request.arrayBuffer()) : Buffer.alloc(0);
      const who = readAdmin({ method, path: url.pathname + url.search, headers, body: raw });
      if (!who) return respond(401, { error: 'Only Admin can ask this.' });

      if (method === 'GET' && path === '/api/admin/overview') return respond(200, overview(url.origin));

      const [, approvalId] = /^\/api\/admin\/approvals\/([\w-]{1,64})$/.exec(path) || [];
      if (method === 'POST' && approvalId) {
        const body = parseJson(raw);
        if (!['approve', 'edit', 'reject'].includes(body.action)) {
          return respond(400, { error: 'Action must be approve, edit, or reject.' });
        }
        const result = await applyApprovalDecision(approvalId, {
          action: body.action,
          actor: `admin:${who}`,
          editedReply: typeof body.editedReply === 'string' ? body.editedReply : ''
        });
        return result.error ? respond(result.statusCode || 400, { error: result.error }) : respond(200, result);
      }
      if (method === 'POST' && path === '/api/admin/backup') {
        const { file, bytes, messages } = await makeBackup();
        return respond(200, { ok: true, backupFile: file, bytes, messages });
      }
      if (method === 'POST' && path === '/api/admin/drain') {
        return respond(200, { ok: true, processed: await drainQueueNow() });
      }
      return respond(404, { error: 'Not found.' });
    }

    return respond(404, { error: 'Not found.' });
  } catch (err) {
    console.error('[telebey-social:netlify]', err instanceof Error ? err.message : err);
    return respond(500, { error: 'Internal server error.' });
  }
}

export const config = {
  path: ['/health', '/webhooks/*', '/api/admin/*']
};
