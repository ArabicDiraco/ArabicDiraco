import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import { getDb } from '../telebeyStore';
import { askSlack } from './api';
import { resolveBotToken, resolveChannelId } from './bots';
import { logSlackEvent } from './store';
import { escaped, fields, header, plain, section, small } from './words';

/**
 * Two-way Live Website Chat <-> Slack Thread bridge.
 *
 * - Each website visitor conversation gets a unique `conversationId` (`chat_...`) and a random
 *   visitor secret (`vtok_...`, stored only as SHA-256 hash) for strict visitor isolation.
 * - First visitor message creates a root message in Slack (`SLACK_CHANNEL_CUSTOMER_SUPPORT` or `SLACK_CHANNEL_ID`),
 *   storing `(slack_channel, slack_thread_ts)` on the conversation.
 * - Every follow-up message from the same visitor posts into that exact `thread_ts`.
 * - Every human agent reply in that Slack thread (via HTTP Events API or Socket Mode) is deduplicated,
 *   matched strictly by `(channel, thread_ts)`, persisted in order (`seq`), and pushed instantaneously
 *   to the visitor's browser over Server-Sent Events (SSE).
 * - Bot/self messages are filtered out strictly to prevent infinite loops.
 * - Temporary Slack outages enqueue into `telebey_slack_outbox` for automatic exponential-backoff retry.
 */

export interface LiveChatConversation {
  id: string;
  userId: string;
  visitorName: string;
  visitorEmail: string;
  pageUrl: string;
  slackChannel: string;
  slackThreadTs: string;
  status: 'open' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface LiveChatMessage {
  id: string;
  conversationId: string;
  seq: number;
  senderRole: 'visitor' | 'agent' | 'system';
  senderName: string;
  body: string;
  clientMsgId: string;
  slackTs: string;
  deliveryStatus: 'pending' | 'delivered' | 'failed';
  createdAt: string;
}

export interface LiveChatStreamEvent {
  type: 'message' | 'status' | 'closed';
  conversationId: string;
  message?: LiveChatMessage;
  messageId?: string;
  deliveryStatus?: 'pending' | 'delivered' | 'failed';
  at: string;
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

function safeEqualHex(aHex: string, bHex: string): boolean {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  return timingSafeEqual(Buffer.from(aHex), Buffer.from(bHex));
}

// ─── Schema & DB helpers ────────────────────────────────────────────────────

let liveChatReady: Promise<void> | null = null;

export const ensureLiveChatTables = (): Promise<void> =>
  (liveChatReady ??= createLiveChatTables().catch((err) => {
    liveChatReady = null;
    throw err;
  }));

async function createLiveChatTables(): Promise<void> {
  const db = await getDb();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_livechat_conversations (
      id TEXT PRIMARY KEY,
      visitor_token_hash TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT '',
      visitor_name TEXT NOT NULL DEFAULT 'Website Visitor',
      visitor_email TEXT NOT NULL DEFAULT '',
      page_url TEXT NOT NULL DEFAULT '',
      slack_channel TEXT NOT NULL DEFAULT '',
      slack_thread_ts TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_livechat_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      client_msg_id TEXT NOT NULL DEFAULT '',
      slack_ts TEXT NOT NULL DEFAULT '',
      slack_event_id TEXT NOT NULL DEFAULT '',
      delivery_status TEXT NOT NULL DEFAULT 'delivered',
      created_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_slack_event_dedup (
      event_id TEXT PRIMARY KEY,
      received_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_slack_outbox (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_retry_at TEXT NOT NULL,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )
  `);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_lc_conv_thread ON telebey_livechat_conversations(slack_channel, slack_thread_ts)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_lc_msg_conv_seq ON telebey_livechat_messages(conversation_id, seq)');
  await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_lc_msg_client ON telebey_livechat_messages(conversation_id, client_msg_id) WHERE client_msg_id <> ''");
  await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_lc_msg_slack_ts ON telebey_livechat_messages(slack_ts) WHERE slack_ts <> ''");
  await db.execute('CREATE INDEX IF NOT EXISTS idx_slack_outbox_retry ON telebey_slack_outbox(next_retry_at)');
}

const run = async (sql: string, args: InValue[] = []) => {
  await ensureLiveChatTables();
  return (await getDb()).execute({ sql, args });
};

const toConversation = (r: Row): LiveChatConversation => ({
  id: String(r.id),
  userId: String(r.user_id ?? ''),
  visitorName: String(r.visitor_name ?? 'Website Visitor'),
  visitorEmail: String(r.visitor_email ?? ''),
  pageUrl: String(r.page_url ?? ''),
  slackChannel: String(r.slack_channel ?? ''),
  slackThreadTs: String(r.slack_thread_ts ?? ''),
  status: String(r.status) === 'closed' ? 'closed' : 'open',
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at)
});

const toMessage = (r: Row): LiveChatMessage => ({
  id: String(r.id),
  conversationId: String(r.conversation_id),
  seq: Number(r.seq),
  senderRole: (String(r.sender_role) as 'visitor' | 'agent' | 'system') || 'visitor',
  senderName: String(r.sender_name ?? ''),
  body: String(r.body ?? ''),
  clientMsgId: String(r.client_msg_id ?? ''),
  slackTs: String(r.slack_ts ?? ''),
  deliveryStatus: (String(r.delivery_status) as 'pending' | 'delivered' | 'failed') || 'delivered',
  createdAt: String(r.created_at)
});

// ─── Realtime SSE Hub (per conversationId) ──────────────────────────────────

type Listener = (event: LiveChatStreamEvent) => void;
const listeners = new Map<string, Set<Listener>>();
const streams = new Map<string, (() => void)[]>();
const PING_MS = 25_000;
const LONGEST_MS = 15 * 60_000;
const MAX_STREAMS_PER_CONV = 6;

export function subscribeLiveChat(conversationId: string, fn: Listener): () => void {
  const set = listeners.get(conversationId) ?? new Set<Listener>();
  set.add(fn);
  listeners.set(conversationId, set);
  return () => {
    set.delete(fn);
    if (!set.size && listeners.get(conversationId) === set) listeners.delete(conversationId);
  };
}

export function emitLiveChatEvent(conversationId: string, event: Omit<LiveChatStreamEvent, 'at' | 'conversationId'>): void {
  const full: LiveChatStreamEvent = { ...event, conversationId, at: new Date().toISOString() };
  for (const fn of [...(listeners.get(conversationId) ?? [])]) {
    try {
      fn(full);
    } catch {
      /* client disconnected */
    }
  }
}

export function liveChatEventStream(conversationId: string, backlog: LiveChatMessage[] = []): Response {
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(out) {
      const send = (chunk: string) => {
        try {
          out.enqueue(encoder.encode(chunk));
        } catch {
          stop();
        }
      };
      const leave = subscribeLiveChat(conversationId, (ev) => {
        const idLine = ev.message ? `id: ${ev.message.seq}\n` : '';
        send(`${idLine}event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);
      });
      const ping = setInterval(() => send(': ping\n\n'), PING_MS);
      const end = setTimeout(() => stop(), LONGEST_MS);
      const mine = () => stop();
      stop = () => {
        stop = () => {};
        leave();
        clearInterval(ping);
        clearTimeout(end);
        const left = (streams.get(conversationId) ?? []).filter((x) => x !== mine);
        if (left.length) streams.set(conversationId, left);
        else streams.delete(conversationId);
        try {
          out.close();
        } catch {
          /* already closed */
        }
      };
      const all = [...(streams.get(conversationId) ?? []), mine];
      streams.set(conversationId, all);
      if (all.length > MAX_STREAMS_PER_CONV) all[0]();

      send(`retry: 2500\nevent: ready\ndata: ${JSON.stringify({ conversationId })}\n\n`);
      for (const msg of backlog) {
        const ev: LiveChatStreamEvent = { type: 'message', conversationId, message: msg, at: msg.createdAt };
        send(`id: ${msg.seq}\nevent: message\ndata: ${JSON.stringify(ev)}\n\n`);
      }
    },
    cancel: () => stop()
  });
  return new Response(body, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no'
    }
  });
}

// ─── Slack Bot Identity & Agent Name Cache ──────────────────────────────────

let cachedBotIdentity: { tokenHash: string; userId: string; botId: string; until: number } | null = null;
const agentNameCache = new Map<string, { name: string; until: number }>();

async function getOwnBotIdentity(token: string): Promise<{ userId: string; botId: string }> {
  const tokenHash = hashToken(token);
  const now = Date.now();
  if (cachedBotIdentity && cachedBotIdentity.tokenHash === tokenHash && cachedBotIdentity.until > now) {
    return { userId: cachedBotIdentity.userId, botId: cachedBotIdentity.botId };
  }
  const res = await askSlack('auth.test', token, undefined, 1);
  if (res.ok) {
    const userId = String(res.user_id ?? '');
    const botId = String(res.bot_id ?? '');
    cachedBotIdentity = { tokenHash, userId, botId, until: now + 30 * 60_000 };
    return { userId, botId };
  }
  return { userId: '', botId: '' };
}

async function resolveAgentDisplayName(slackUserId: string, token: string): Promise<string> {
  if (!slackUserId) return 'Telebey Support';
  const now = Date.now();
  const cached = agentNameCache.get(slackUserId);
  if (cached && cached.until > now) return cached.name;
  if (!token) return 'Telebey Support';
  const res = await askSlack('users.info', token, { user: slackUserId }, 1);
  const profile = res.user?.profile;
  const name = (profile?.display_name || profile?.real_name || res.user?.real_name || res.user?.name || '').trim().slice(0, 80) || 'Telebey Support';
  agentNameCache.set(slackUserId, { name, until: now + 30 * 60_000 });
  return name;
}

/** Converts Slack mrkdwn entities into clean plain text safe to render in the chat widget. */
function cleanSlackText(raw: string): string {
  return raw
    .replace(/<((?:https?:\/\/|mailto:)[^|>]+)\|([^>]+)>/g, '$2 ($1)')
    .replace(/<((?:https?:\/\/|mailto:)[^>]+)>/g, '$1')
    .replace(/<@[A-Z0-9]+(?:\|([^>]+))?>/g, (_, label) => (label ? `@${label}` : ''))
    .replace(/<#[A-Z0-9]+(?:\|([^>]+))?>/g, (_, label) => (label ? `#${label}` : ''))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
    .slice(0, 4000);
}

// ─── Conversation CRUD & Access Control ─────────────────────────────────────

export async function verifyConversationAccess(
  conversationId: string,
  visitorToken: string,
  userId?: string | null
): Promise<LiveChatConversation | null> {
  if (!conversationId) return null;
  const row = (await run('SELECT * FROM telebey_livechat_conversations WHERE id = ?', [conversationId])).rows[0];
  if (!row) return null;
  const storedHash = String(row.visitor_token_hash ?? '');
  const tokenOk = visitorToken ? safeEqualHex(hashToken(visitorToken), storedHash) : false;
  const ownerOk = Boolean(userId && String(row.user_id ?? '') === userId);
  if (!tokenOk && !ownerOk) return null;
  return toConversation(row);
}

export async function listConversationMessages(conversationId: string, sinceSeq = 0): Promise<LiveChatMessage[]> {
  const rows = (
    await run('SELECT * FROM telebey_livechat_messages WHERE conversation_id = ? AND seq > ? ORDER BY seq ASC LIMIT 200', [conversationId, sinceSeq])
  ).rows;
  return rows.map(toMessage);
}

export async function closeConversation(conversationId: string, visitorToken: string, userId?: string | null): Promise<boolean> {
  const conv = await verifyConversationAccess(conversationId, visitorToken, userId);
  if (!conv) return false;
  const now = new Date().toISOString();
  await run("UPDATE telebey_livechat_conversations SET status = 'closed', updated_at = ? WHERE id = ?", [now, conv.id]);
  emitLiveChatEvent(conv.id, { type: 'closed' });
  return true;
}

// ─── Slack Posting Helpers (Root Thread + Thread Follow-up) ─────────────────

async function postLiveChatToSlack(
  conv: LiveChatConversation,
  msg: LiveChatMessage,
  isRoot: boolean
): Promise<{ ok: boolean; channel?: string; ts?: string; configured: boolean; error?: string }> {
  const token = resolveBotToken('customer');
  const channel = conv.slackChannel || resolveChannelId('customer-support');
  if (!token || !channel) {
    return { ok: false, configured: false, error: 'Slack customer bot or channel is not configured.' };
  }

  const timeLabel = new Date(msg.createdAt).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  let payload: Record<string, unknown>;

  if (isRoot || !conv.slackThreadTs) {
    const metaFields: Record<string, string> = {
      Source: 'Telebey Website – Live Chat',
      'Conversation ID': conv.id,
      Visitor: conv.visitorName || 'Website Visitor',
      ...(conv.visitorEmail ? { Email: conv.visitorEmail } : {}),
      ...(conv.pageUrl ? { Page: conv.pageUrl } : {}),
      'Sent at': timeLabel
    };
    payload = {
      channel,
      text: escaped(`Telebey Website – Live Chat [${conv.id}] from ${conv.visitorName || 'Website Visitor'}`),
      mrkdwn: false,
      parse: 'none',
      link_names: false,
      unfurl_links: false,
      unfurl_media: false,
      blocks: [
        header('Telebey Website – Live Chat'),
        fields(metaFields),
        section(msg.body),
        small(`Reply inside this thread to respond directly to ${conv.visitorName || 'the visitor'} (${conv.id}).`)
      ]
    };
  } else {
    payload = {
      channel,
      thread_ts: conv.slackThreadTs,
      text: escaped(`${conv.visitorName || 'Website Visitor'}: ${msg.body}`),
      mrkdwn: false,
      parse: 'none',
      link_names: false,
      unfurl_links: false,
      unfurl_media: false,
      blocks: [
        small(`${conv.visitorName || 'Website Visitor'} · ${timeLabel}`),
        section(msg.body)
      ]
    };
  }

  const sent = await askSlack('chat.postMessage', token, payload);
  if (!sent.ok || !sent.ts) {
    await logSlackEvent({
      botId: 'customer',
      channelKey: 'customer-support',
      eventType: isRoot ? 'livechat.started' : 'livechat.visitor_message',
      ok: false,
      message: `Live chat Slack post failed (${conv.id}): ${sent.error || 'unknown error'}`,
      target: conv.id
    });
    return { ok: false, configured: true, error: sent.error || 'Slack delivery failed' };
  }

  const resolvedChannel = sent.channel || channel;
  await logSlackEvent({
    botId: 'customer',
    channelKey: 'customer-support',
    eventType: isRoot ? 'livechat.started' : 'livechat.visitor_message',
    ok: true,
    message: `Live chat ${conv.id}`,
    slackTs: sent.ts,
    channel: resolvedChannel,
    target: conv.id
  });
  return { ok: true, configured: true, channel: resolvedChannel, ts: sent.ts };
}

// ─── Outbox Queue for Reliable Retry ────────────────────────────────────────

export async function enqueueSlackOutbox(kind: 'contact' | 'livechat_root' | 'livechat_reply', refId: string, payload: Record<string, unknown>, lastError: string): Promise<void> {
  const id = `out_${randomUUID().slice(0, 12)}`;
  const now = Date.now();
  const nextRetry = new Date(now + 5_000).toISOString();
  await run(
    `INSERT INTO telebey_slack_outbox (id, kind, ref_id, payload_json, attempts, next_retry_at, last_error, created_at)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
    [id, kind, refId, JSON.stringify(payload), nextRetry, lastError.slice(0, 300), new Date(now).toISOString()]
  );
}

const BACKOFF_SECONDS = [5, 15, 45, 120, 300, 600, 900, 1800];

/** Attempts delivery of due outbox items. Safe to call both on a timer and directly in tests. */
export async function flushSlackOutboxOnce(): Promise<{ processed: number; delivered: number }> {
  const nowIso = new Date().toISOString();
  const rows = (await run('SELECT * FROM telebey_slack_outbox WHERE next_retry_at <= ? ORDER BY created_at ASC LIMIT 25', [nowIso])).rows;
  let processed = 0;
  let delivered = 0;

  for (const r of rows) {
    processed++;
    const outboxId = String(r.id);
    const kind = String(r.kind);
    const attempts = Number(r.attempts);
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(r.payload_json || '{}'));
    } catch {
      await run('DELETE FROM telebey_slack_outbox WHERE id = ?', [outboxId]);
      continue;
    }

    let ok = false;
    let error = '';

    if (kind === 'livechat_root' || kind === 'livechat_reply') {
      const convId = String(payload.conversationId ?? '');
      const msgId = String(payload.messageId ?? '');
      const convRow = (await run('SELECT * FROM telebey_livechat_conversations WHERE id = ?', [convId])).rows[0];
      const msgRow = (await run('SELECT * FROM telebey_livechat_messages WHERE id = ?', [msgId])).rows[0];
      if (!convRow || !msgRow) {
        await run('DELETE FROM telebey_slack_outbox WHERE id = ?', [outboxId]);
        continue;
      }
      const conv = toConversation(convRow);
      const msg = toMessage(msgRow);
      // If a reply is waiting for the root thread_ts, wait one cycle if root hasn't landed yet
      const isRoot = kind === 'livechat_root' || !conv.slackThreadTs;
      const sent = await postLiveChatToSlack(conv, msg, isRoot);
      if (sent.ok && sent.ts) {
        ok = true;
        if (isRoot && !conv.slackThreadTs) {
          await run('UPDATE telebey_livechat_conversations SET slack_channel = ?, slack_thread_ts = ?, updated_at = ? WHERE id = ?', [
            sent.channel ?? conv.slackChannel,
            sent.ts,
            new Date().toISOString(),
            conv.id
          ]);
        }
        await run("UPDATE telebey_livechat_messages SET slack_ts = ?, delivery_status = 'delivered' WHERE id = ?", [sent.ts, msg.id]);
        emitLiveChatEvent(conv.id, { type: 'status', messageId: msg.id, deliveryStatus: 'delivered' });
      } else {
        error = sent.error || 'Slack retry failed';
      }
    } else if (kind === 'contact') {
      const token = resolveBotToken('customer');
      const channel = resolveChannelId('customer-support');
      if (token && channel && payload.slackBody && typeof payload.slackBody === 'object') {
        const body = { ...(payload.slackBody as Record<string, unknown>), channel };
        const sent = await askSlack('chat.postMessage', token, body, 1);
        if (sent.ok) {
          ok = true;
          await logSlackEvent({
            botId: 'customer',
            channelKey: 'customer-support',
            eventType: 'support.ticket',
            ok: true,
            message: String(payload.summary ?? 'Contact form retry delivered'),
            slackTs: sent.ts,
            channel: sent.channel ?? channel,
            target: String(r.ref_id ?? '')
          });
        } else {
          error = sent.error || 'Contact retry failed';
        }
      } else {
        error = 'Slack not configured';
      }
    }

    if (ok) {
      delivered++;
      await run('DELETE FROM telebey_slack_outbox WHERE id = ?', [outboxId]);
    } else if (attempts >= BACKOFF_SECONDS.length) {
      if (kind === 'livechat_root' || kind === 'livechat_reply') {
        const msgId = String(payload.messageId ?? '');
        const convId = String(payload.conversationId ?? '');
        if (msgId) {
          await run("UPDATE telebey_livechat_messages SET delivery_status = 'failed' WHERE id = ?", [msgId]);
          if (convId) emitLiveChatEvent(convId, { type: 'status', messageId: msgId, deliveryStatus: 'failed' });
        }
      }
      await run('DELETE FROM telebey_slack_outbox WHERE id = ?', [outboxId]);
    } else {
      const nextMs = BACKOFF_SECONDS[Math.min(attempts, BACKOFF_SECONDS.length - 1)] * 1000;
      await run('UPDATE telebey_slack_outbox SET attempts = ?, next_retry_at = ?, last_error = ? WHERE id = ?', [
        attempts + 1,
        new Date(Date.now() + nextMs).toISOString(),
        error.slice(0, 300),
        outboxId
      ]);
    }
  }
  return { processed, delivered };
}

let outboxWorkerStarted = false;
export function startSlackOutboxWorker(): void {
  if (outboxWorkerStarted) return;
  outboxWorkerStarted = true;
  setInterval(() => {
    void flushSlackOutboxOnce().catch((err) => console.error('[slack:outbox]', err));
  }, 15_000).unref();
}

// ─── Visitor -> Slack Message Entrypoint ────────────────────────────────────

export interface SendVisitorMessageInput {
  conversationId?: string;
  visitorToken?: string;
  userId?: string | null;
  visitorName?: string;
  visitorEmail?: string;
  pageUrl?: string;
  body: string;
  clientMsgId?: string;
}

export interface SendVisitorMessageResult {
  conversation: LiveChatConversation;
  visitorToken?: string;
  message: LiveChatMessage;
  duplicate: boolean;
  slack: {
    delivered: boolean;
    queued: boolean;
    configured: boolean;
  };
}

export async function sendVisitorMessage(input: SendVisitorMessageInput): Promise<SendVisitorMessageResult> {
  const cleanBody = String(input.body ?? '').trim();
  if (!cleanBody || cleanBody.length > 2000) {
    throw new Error('Please enter a message between 1 and 2000 characters.');
  }

  const cleanName = String(input.visitorName ?? '').trim().slice(0, 100) || 'Website Visitor';
  const cleanEmail = String(input.visitorEmail ?? '').trim().slice(0, 160);
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const cleanPage = String(input.pageUrl ?? '').trim().slice(0, 250);
  const cleanClientId = String(input.clientMsgId ?? '').trim().slice(0, 80);

  let conv: LiveChatConversation | null = null;
  let freshVisitorToken: string | undefined;
  let isNewConversation = false;

  if (input.conversationId) {
    conv = await verifyConversationAccess(input.conversationId, input.visitorToken ?? '', input.userId);
    if (!conv) throw new Error('FORBIDDEN_CONVERSATION');
    if (conv.status === 'closed') {
      // Re-open if the visitor sends a follow-up in their own conversation
      await run("UPDATE telebey_livechat_conversations SET status = 'open', updated_at = ? WHERE id = ?", [new Date().toISOString(), conv.id]);
      conv = { ...conv, status: 'open' };
    }
  } else {
    isNewConversation = true;
    const convId = `chat_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    freshVisitorToken = `vtok_${randomBytes(24).toString('hex')}`;
    const now = new Date().toISOString();
    await run(
      `INSERT INTO telebey_livechat_conversations
        (id, visitor_token_hash, user_id, visitor_name, visitor_email, page_url, slack_channel, slack_thread_ts, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, '', '', 'open', ?, ?)`,
      [convId, hashToken(freshVisitorToken), input.userId ?? '', cleanName, cleanEmail, cleanPage, now, now]
    );
    conv = {
      id: convId,
      userId: input.userId ?? '',
      visitorName: cleanName,
      visitorEmail: cleanEmail,
      pageUrl: cleanPage,
      slackChannel: '',
      slackThreadTs: '',
      status: 'open',
      createdAt: now,
      updatedAt: now
    };
  }

  // Deduplication via clientMsgId
  if (cleanClientId) {
    const existing = (
      await run('SELECT * FROM telebey_livechat_messages WHERE conversation_id = ? AND client_msg_id = ? LIMIT 1', [conv.id, cleanClientId])
    ).rows[0];
    if (existing) {
      const msg = toMessage(existing);
      return {
        conversation: conv,
        visitorToken: freshVisitorToken,
        message: msg,
        duplicate: true,
        slack: {
          delivered: msg.deliveryStatus === 'delivered',
          queued: msg.deliveryStatus === 'pending',
          configured: Boolean(resolveBotToken('customer') && resolveChannelId('customer-support'))
        }
      };
    }
  }

  const now = new Date().toISOString();
  const nextSeq = Number((await run('SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM telebey_livechat_messages WHERE conversation_id = ?', [conv.id])).rows[0]?.next_seq ?? 1);
  const msgId = `cmsg_${randomUUID().replace(/-/g, '').slice(0, 14)}`;

  await run(
    `INSERT INTO telebey_livechat_messages
      (id, conversation_id, seq, sender_role, sender_name, body, client_msg_id, slack_ts, slack_event_id, delivery_status, created_at)
      VALUES (?, ?, ?, 'visitor', ?, ?, ?, '', '', 'pending', ?)`,
    [msgId, conv.id, nextSeq, conv.visitorName, cleanBody, cleanClientId, now]
  );
  await run('UPDATE telebey_livechat_conversations SET updated_at = ? WHERE id = ?', [now, conv.id]);

  let msg: LiveChatMessage = {
    id: msgId,
    conversationId: conv.id,
    seq: nextSeq,
    senderRole: 'visitor',
    senderName: conv.visitorName,
    body: cleanBody,
    clientMsgId: cleanClientId,
    slackTs: '',
    deliveryStatus: 'pending',
    createdAt: now
  };

  const isRoot = isNewConversation || !conv.slackThreadTs;
  const sent = await postLiveChatToSlack(conv, msg, isRoot);

  let queued = false;
  if (sent.ok && sent.ts) {
    if (isRoot && !conv.slackThreadTs) {
      conv = { ...conv, slackChannel: sent.channel ?? conv.slackChannel, slackThreadTs: sent.ts, updatedAt: now };
      await run('UPDATE telebey_livechat_conversations SET slack_channel = ?, slack_thread_ts = ?, updated_at = ? WHERE id = ?', [
        conv.slackChannel,
        conv.slackThreadTs,
        now,
        conv.id
      ]);
    }
    msg = { ...msg, slackTs: sent.ts, deliveryStatus: 'delivered' };
    await run("UPDATE telebey_livechat_messages SET slack_ts = ?, delivery_status = 'delivered' WHERE id = ?", [sent.ts, msg.id]);
  } else if (sent.configured) {
    // Temporary Slack outage: persist in outbox so zero messages are lost
    queued = true;
    await enqueueSlackOutbox(isRoot ? 'livechat_root' : 'livechat_reply', msg.id, { conversationId: conv.id, messageId: msg.id }, sent.error || 'Temporary Slack error');
  } else {
    msg = { ...msg, deliveryStatus: 'failed' };
    await run("UPDATE telebey_livechat_messages SET delivery_status = 'failed' WHERE id = ?", [msg.id]);
  }

  emitLiveChatEvent(conv.id, { type: 'message', message: msg });

  return {
    conversation: conv,
    visitorToken: freshVisitorToken,
    message: msg,
    duplicate: false,
    slack: {
      delivered: sent.ok,
      queued,
      configured: sent.configured
    }
  };
}

// ─── Slack Thread Reply -> Website Chat (Events API & Socket Mode) ──────────

export interface SlackEventEnvelope {
  type?: string;
  event_id?: string;
  team_id?: string;
  event?: {
    type?: string;
    subtype?: string;
    channel?: string;
    user?: string;
    bot_id?: string;
    app_id?: string;
    text?: string;
    ts?: string;
    thread_ts?: string;
  };
}

export async function handleSlackEventCallback(payload: SlackEventEnvelope): Promise<{
  handled: boolean;
  duplicate?: boolean;
  ignoredReason?: string;
  conversationId?: string;
  messageId?: string;
}> {
  if (payload.type !== 'event_callback' || !payload.event) {
    return { handled: false, ignoredReason: 'not_event_callback' };
  }

  const eventId = String(payload.event_id ?? '').trim();
  if (eventId) {
    const inserted = await run('INSERT OR IGNORE INTO telebey_slack_event_dedup (event_id, received_at) VALUES (?, ?)', [
      eventId,
      new Date().toISOString()
    ]);
    if (inserted.rowsAffected === 0) {
      return { handled: false, duplicate: true, ignoredReason: 'duplicate_event_id' };
    }
    // Keep dedup table tidy (7 days)
    const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
    void run('DELETE FROM telebey_slack_event_dedup WHERE received_at < ?', [cutoff]).catch(() => {});
  }

  const ev = payload.event;
  if (ev.type !== 'message') return { handled: false, ignoredReason: 'not_message' };
  // Never loop on bot messages, edits, deletions, channel joins, or app messages
  if (ev.subtype || ev.bot_id || ev.app_id) return { handled: false, ignoredReason: 'bot_or_subtype' };
  // Must be a reply inside a thread (NOT a top-level message)
  if (!ev.thread_ts || !ev.ts || ev.thread_ts === ev.ts) return { handled: false, ignoredReason: 'not_thread_reply' };
  if (!ev.channel || !ev.text?.trim()) return { handled: false, ignoredReason: 'missing_channel_or_text' };

  const token = resolveBotToken('customer');
  if (token && ev.user) {
    const own = await getOwnBotIdentity(token);
    if (own.userId && ev.user === own.userId) {
      return { handled: false, ignoredReason: 'own_bot_user' };
    }
  }

  // Strict 1-to-1 lookup by exact Slack (channel, thread_ts) — prevents cross-customer replies!
  const convRow = (
    await run('SELECT * FROM telebey_livechat_conversations WHERE slack_channel = ? AND slack_thread_ts = ? LIMIT 1', [
      ev.channel,
      ev.thread_ts
    ])
  ).rows[0];
  if (!convRow) {
    return { handled: false, ignoredReason: 'unknown_thread' };
  }
  const conv = toConversation(convRow);

  // Deduplicate by Slack message ts as second safeguard
  const existingTs = (await run('SELECT id FROM telebey_livechat_messages WHERE slack_ts = ? LIMIT 1', [ev.ts])).rows[0];
  if (existingTs) {
    return { handled: false, duplicate: true, ignoredReason: 'duplicate_slack_ts', conversationId: conv.id };
  }

  const cleanText = cleanSlackText(ev.text);
  if (!cleanText) return { handled: false, ignoredReason: 'empty_after_clean' };

  const agentName = await resolveAgentDisplayName(ev.user ?? '', token);
  const now = new Date().toISOString();
  const nextSeq = Number((await run('SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM telebey_livechat_messages WHERE conversation_id = ?', [conv.id])).rows[0]?.next_seq ?? 1);
  const msgId = `cmsg_${randomUUID().replace(/-/g, '').slice(0, 14)}`;

  await run(
    `INSERT INTO telebey_livechat_messages
      (id, conversation_id, seq, sender_role, sender_name, body, client_msg_id, slack_ts, slack_event_id, delivery_status, created_at)
      VALUES (?, ?, ?, 'agent', ?, ?, '', ?, ?, 'delivered', ?)`,
    [msgId, conv.id, nextSeq, agentName, cleanText, ev.ts, eventId, now]
  );
  await run("UPDATE telebey_livechat_conversations SET status = 'open', updated_at = ? WHERE id = ?", [now, conv.id]);

  const msg: LiveChatMessage = {
    id: msgId,
    conversationId: conv.id,
    seq: nextSeq,
    senderRole: 'agent',
    senderName: agentName,
    body: cleanText,
    clientMsgId: '',
    slackTs: ev.ts,
    deliveryStatus: 'delivered',
    createdAt: now
  };

  emitLiveChatEvent(conv.id, { type: 'message', message: msg });

  return { handled: true, conversationId: conv.id, messageId: msg.id };
}
