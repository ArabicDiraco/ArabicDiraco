import { randomUUID } from 'node:crypto';
import type { InValue, Row } from '@libsql/client';
import { addColumns } from '../db';
import { deleteRequests } from '../telebeySiteStore';
import { getDb, logAudit } from '../telebeyStore';
import { askSlack } from './api';
import { resolveBotToken, resolveChannelId, SLACK_BOTS, SLACK_CHANNEL_ENVS, type SlackBotId, type SlackChannelKey } from './bots';

/** What went to Slack, and what waits for a person. Neither says who a customer is: only which order, SIM or question it is about. */

const DAY = 86_400_000;
const KEEP_EVENTS = 30 * DAY;
const KEEP_APPROVALS = 90 * DAY;

export type ApprovalCategory = 'finance' | 'order' | 'esim' | 'support' | 'incident';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'escalated';

export interface SlackApprovalRecord {
  id: string;
  category: ApprovalCategory;
  targetId: string;
  summary: string;
  amountCents: number | null;
  currency: string;
  requiresHumanFinanceApproval: boolean;
  status: ApprovalStatus;
  decidedBy: string;
  decidedAt: string | null;
  channelKey: string;
  createdAt: string;
}

export interface SlackEventLogRecord {
  id: string;
  botId: string;
  channelKey: string;
  eventType: string;
  ok: boolean;
  message: string;
  slackTs: string;
  createdAt: string;
}

let tablesReady: Promise<void> | null = null;

export const ensureSlackTables = (): Promise<void> => (tablesReady ??= makeTables().catch((err) => {
  tablesReady = null;
  throw err;
}));

async function makeTables(): Promise<void> {
  const db = await getDb();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_slack_events (
      id TEXT PRIMARY KEY,
      bot_id TEXT NOT NULL,
      channel_key TEXT NOT NULL,
      event_type TEXT NOT NULL,
      ok INTEGER NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      slack_ts TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS telebey_slack_approvals (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      target_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      amount_cents INTEGER,
      currency TEXT NOT NULL DEFAULT 'USD',
      requires_human_finance INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      decided_by TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      channel_key TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )
  `);
  const known = (await db.execute('PRAGMA table_info(telebey_slack_events)')).rows.some((r) => r.name === 'target');
  // What it is about, which channel of Slack it is in, and whether it has to go there too.
  await addColumns(db, 'telebey_slack_events', { target: "TEXT NOT NULL DEFAULT ''", channel: "TEXT NOT NULL DEFAULT ''", forget: 'INTEGER NOT NULL DEFAULT 0' });
  if (!known) await dropNames();
}

/** The first version kept names, email addresses and questions of customers in both tables. */
async function dropNames(): Promise<void> {
  const db = await getDb();
  for (const r of (await db.execute("SELECT id, message FROM telebey_slack_events WHERE event_type = 'support.ticket'")).rows) {
    await db.execute({ sql: 'UPDATE telebey_slack_events SET target = ? WHERE id = ?', args: [/msg-[0-9a-f]{8}/.exec(String(r.message))?.[0] ?? '', r.id] });
  }
  await db.batch([
    "UPDATE telebey_slack_events SET message = '' WHERE ok = 1",
    "UPDATE telebey_slack_approvals SET summary = category || ' ' || target_id WHERE category <> 'incident'"
  ], 'write');
}

const run = async (sql: string, args: InValue[] = []) => {
  await ensureSlackTables();
  return (await getDb()).execute({ sql, args });
};

// ─── What was sent ──────────────────────────────────────────────────────────

export async function logSlackEvent(entry: {
  botId: SlackBotId; channelKey: SlackChannelKey; eventType: string; ok: boolean; message: string; slackTs?: string; channel?: string; target?: string;
}): Promise<void> {
  await run(
    `INSERT INTO telebey_slack_events (id, bot_id, channel_key, event_type, ok, message, slack_ts, channel, target, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(), entry.botId, entry.channelKey, entry.eventType, entry.ok ? 1 : 0, entry.message.slice(0, 500), entry.slackTs ?? '', entry.channel ?? '',
      entry.target ?? '', new Date().toISOString()
    ]
  );
}

export async function listSlackEvents(limit = 50): Promise<SlackEventLogRecord[]> {
  return (await run('SELECT * FROM telebey_slack_events ORDER BY created_at DESC LIMIT ?', [limit])).rows.map((r) => ({
    id: String(r.id),
    botId: String(r.bot_id),
    channelKey: String(r.channel_key),
    eventType: String(r.event_type),
    ok: Number(r.ok) === 1,
    message: String(r.message ?? ''),
    slackTs: String(r.slack_ts ?? ''),
    createdAt: String(r.created_at)
  }));
}

/** Whether a message of this kind already arrived since then. */
export const sentSince = async (eventType: string, since: string): Promise<boolean> =>
  (await run('SELECT 1 FROM telebey_slack_events WHERE event_type = ? AND ok = 1 AND created_at >= ? LIMIT 1', [eventType, since])).rows.length > 0;

// ─── What waits for a person ────────────────────────────────────────────────

const toApproval = (r: Row): SlackApprovalRecord => ({
  id: String(r.id),
  category: String(r.category) as ApprovalCategory,
  targetId: String(r.target_id),
  summary: String(r.summary),
  amountCents: r.amount_cents === null ? null : Number(r.amount_cents),
  currency: String(r.currency ?? 'USD'),
  requiresHumanFinanceApproval: Number(r.requires_human_finance) === 1,
  status: String(r.status) as ApprovalStatus,
  decidedBy: String(r.decided_by ?? ''),
  decidedAt: r.decided_at ? String(r.decided_at) : null,
  channelKey: String(r.channel_key ?? ''),
  createdAt: String(r.created_at)
});

export async function createApprovalItem(input: {
  category: ApprovalCategory;
  targetId: string;
  summary: string;
  amountCents?: number | null;
  currency?: string;
  requiresHumanFinanceApproval?: boolean;
  channelKey: SlackChannelKey;
}): Promise<SlackApprovalRecord> {
  const id = `apr_${randomUUID().slice(0, 10)}`;
  await run(
    `INSERT INTO telebey_slack_approvals
      (id, category, target_id, summary, amount_cents, currency, requires_human_finance, status, decided_by, decided_at, channel_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', '', NULL, ?, ?)`,
    [
      id, input.category, input.targetId, input.summary.slice(0, 500), input.amountCents ?? null, input.currency ?? 'USD',
      input.requiresHumanFinanceApproval || input.category === 'finance' ? 1 : 0, input.channelKey, new Date().toISOString()
    ]
  );
  return (await getApprovalItem(id))!;
}

export async function getApprovalItem(id: string): Promise<SlackApprovalRecord | null> {
  const row = (await run('SELECT * FROM telebey_slack_approvals WHERE id = ?', [id])).rows[0];
  return row ? toApproval(row) : null;
}

/** What still waits comes first, however old it is. */
export const listApprovals = async (limit = 50): Promise<SlackApprovalRecord[]> =>
  (await run("SELECT * FROM telebey_slack_approvals ORDER BY status = 'pending' DESC, created_at DESC LIMIT ?", [limit])).rows.map(toApproval);

export const countPending = async (): Promise<number> =>
  Number((await run("SELECT COUNT(*) AS n FROM telebey_slack_approvals WHERE status = 'pending'")).rows[0].n);

/** Only the first decision counts. `done` is false when somebody was earlier, and then `item` says who. `actor` is for the log. */
export async function recordApprovalDecision(
  id: string,
  status: Exclude<ApprovalStatus, 'pending'>,
  decidedBy: string,
  actor: string
): Promise<{ item: SlackApprovalRecord; done: boolean } | null> {
  const done = (await run("UPDATE telebey_slack_approvals SET status = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'", [
    status, decidedBy.slice(0, 120), new Date().toISOString(), id
  ])).rowsAffected === 1;
  const item = await getApprovalItem(id);
  if (!item) return null;
  if (done) {
    await logAudit(
      actor,
      `SLACK_${status.toUpperCase()}`,
      item.targetId,
      `${item.category} (${id}): ${status} via Slack/Admin. Finance guardrail: bots never execute payments, refunds, or contracts automatically.`
    );
  }
  return { item, done };
}

// ─── Throwing away ──────────────────────────────────────────────────────────

/** The questions of a deleted customer go from Slack too. When Slack is away, it is tried again every hour. */
export async function forgetInSlack(targets: string[]): Promise<void> {
  if (!targets.length) return;
  const these = targets.map(() => '?').join(', ');
  await run(`DELETE FROM telebey_slack_approvals WHERE target_id IN (${these})`, targets);
  await run(`UPDATE telebey_slack_events SET forget = 1 WHERE target IN (${these})`, targets);
  void dropForgotten().catch((err) => console.error('[slack]', err));
}

/** Slack says this when it is gone already, or isn't ours to remove. */
const NO_USE = new Set(['message_not_found', 'channel_not_found', 'cant_delete_message', 'is_archived', 'invalid_auth', 'account_inactive', 'token_revoked']);

async function dropForgotten(): Promise<void> {
  for (const r of (await run('SELECT * FROM telebey_slack_events WHERE forget = 1 LIMIT 500')).rows) {
    const token = String(r.bot_id) in SLACK_BOTS ? resolveBotToken(String(r.bot_id) as SlackBotId) : '';
    const channel = String(r.channel) || (String(r.channel_key) in SLACK_CHANNEL_ENVS ? resolveChannelId(String(r.channel_key) as SlackChannelKey) : '');
    if (r.slack_ts && channel && token) {
      const gone = await askSlack('chat.delete', token, { channel, ts: String(r.slack_ts) });
      if (!gone.ok && !NO_USE.has(gone.error ?? '')) continue;
    }
    await run('DELETE FROM telebey_slack_events WHERE id = ?', [r.id]);
  }
}

/** Every hour. Where a question is in Slack stays known as long as the question is there, because it has to go along with it. */
export async function tidySlack(): Promise<void> {
  const before = (ms: number) => new Date(Date.now() - ms).toISOString();
  await dropForgotten();
  await deleteRequests(); // makes the website's tables if nobody has opened a page yet
  await run(
    `DELETE FROM telebey_slack_events WHERE created_at < ? AND (forget = 0 OR created_at < ?)
      AND NOT (ok = 1 AND target IN (SELECT id FROM telebey_messages))`,
    [before(KEEP_EVENTS), before(2 * KEEP_APPROVALS)]
  );
  await run('DELETE FROM telebey_slack_approvals WHERE coalesce(decided_at, created_at) < ?', [before(KEEP_APPROVALS)]);
}
