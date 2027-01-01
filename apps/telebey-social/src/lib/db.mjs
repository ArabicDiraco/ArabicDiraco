import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { plain, sanitizeForLog } from './sanitize.mjs';
import { fingerprint, isSealed, newestKey, open, openVault, seal } from './vault.mjs';

let dbInstance = null;
let dbFilePath = '';
let pepper = null;

const DAY = 86_400_000;
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const newId = (kind) => `${kind}_${randomUUID().replaceAll('-', '').slice(0, 16)}`;

/** What says who somebody is, or what they wrote. These columns are always locked. See vault.mjs. */
const LOCKED = {
  social_messages: ['sender_id', 'sender_handle', 'thread_id', 'incoming_text', 'draft_reply', 'final_reply', 'provider_response'],
  social_approvals: ['edited_reply', 'note'],
  social_audit: ['details']
};
const about = (table, column, id) => `${table}.${column} ${id}`;
const lock = (table, column, id, text) => seal(text, about(table, column, id));
const read = (table, column, row) => open(row[column], about(table, column, row.id));

export function getDbPath() {
  return resolve(process.env.SOCIAL_DB_PATH || './data/telebey-social.sqlite');
}

/** Opens a database for reading and writing. A second program, such as the one for backups, can have it open too. */
function openFile(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
  return db;
}

export function initDb(customPath) {
  const target = resolve(customPath || getDbPath());
  if (dbInstance && dbFilePath === target) return dbInstance;
  closeDb();
  mkdirSync(dirname(target), { recursive: true });
  openVault(dirname(target));
  const db = openFile(target);
  for (const file of [target, `${target}-wal`, `${target}-shm`]) {
    try { chmodSync(file, 0o600); } catch { /* isn't there yet */ }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS social_messages (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'dm',
      external_id TEXT NOT NULL DEFAULT '',
      sender_id TEXT NOT NULL DEFAULT '',
      sender_handle TEXT NOT NULL DEFAULT '',
      thread_id TEXT NOT NULL DEFAULT '',
      incoming_text TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      intent TEXT NOT NULL DEFAULT 'general',
      urgent INTEGER NOT NULL DEFAULT 0,
      draft_reply TEXT NOT NULL DEFAULT '',
      final_reply TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'queued',
      slack_channel TEXT NOT NULL DEFAULT '',
      slack_ts TEXT NOT NULL DEFAULT '',
      provider_response TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_social_messages_platform_time
      ON social_messages (platform, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_social_messages_status
      ON social_messages (status, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_social_messages_dedupe
      ON social_messages (platform, external_id) WHERE external_id <> '';

    CREATE TABLE IF NOT EXISTS social_jobs (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 4,
      next_run_at TEXT NOT NULL,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (message_id) REFERENCES social_messages(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_social_jobs_due
      ON social_jobs (status, next_run_at);

    CREATE TABLE IF NOT EXISTS social_approvals (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      slack_channel TEXT NOT NULL DEFAULT '',
      slack_ts TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      decided_by TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      edited_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (message_id) REFERENCES social_messages(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_social_approvals_status
      ON social_approvals (status, created_at DESC);

    CREATE TABLE IF NOT EXISTS social_audit (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS social_meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);

    CREATE TABLE IF NOT EXISTS social_backups (
      file TEXT PRIMARY KEY,
      at TEXT NOT NULL,
      bytes INTEGER NOT NULL DEFAULT 0,
      messages INTEGER NOT NULL DEFAULT 0,
      places TEXT NOT NULL DEFAULT '{}',
      error TEXT NOT NULL DEFAULT ''
    );
  `);
  addColumn(db, 'social_messages', 'sender_key', "TEXT NOT NULL DEFAULT ''");
  addColumn(db, 'social_messages', 'auto', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'social_approvals', 'note', "TEXT NOT NULL DEFAULT ''");
  db.exec("CREATE INDEX IF NOT EXISTS idx_social_messages_sender ON social_messages (sender_key, created_at) WHERE sender_key <> ''");

  pepper = readPepper(db);
  lockWhatIsOpen(db);
  dbInstance = db;
  dbFilePath = target;
  return db;
}

function addColumn(db, table, name, type) {
  if (db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
}

function together(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Also shows whether the key is the right one: with a wrong one the chatbot doesn't start, instead of writing what nobody can read. */
function readPepper(db) {
  const row = db.prepare("SELECT value FROM social_meta WHERE name = 'pepper'").get();
  if (row) return Buffer.from(open(row.value, 'social_meta pepper'), 'base64');
  const fresh = randomBytes(32);
  db.prepare("INSERT INTO social_meta (name, value) VALUES ('pepper', ?)").run(seal(fresh.toString('base64'), 'social_meta pepper'));
  return fresh;
}

/** Rows from before this version were readable, and rows from before a new key are locked with the old one. */
function lockWhatIsOpen(db) {
  const start = `s1:${newestKey()}:%`;
  const changed = together(db, () => {
    let n = 0;
    for (const [table, columns] of Object.entries(LOCKED)) {
      const rows = db.prepare(`SELECT * FROM ${table} WHERE ${columns.map((c) => `(${c} <> '' AND ${c} NOT LIKE ?)`).join(' OR ')}`).all(...columns.map(() => start));
      for (const row of rows) {
        const now = Object.fromEntries(columns.map((c) => [c, isSealed(row[c]) ? read(table, c, row) : String(row[c])]));
        if (table === 'social_messages') {
          const seen = String(row.external_id);
          if (seen && !seen.startsWith('h1:')) db.prepare('UPDATE social_messages SET external_id = ? WHERE id = ?').run(fingerprint(pepper, 'message', row.platform, seen), row.id);
          if (!row.sender_key && now.sender_id) db.prepare('UPDATE social_messages SET sender_key = ? WHERE id = ?').run(fingerprint(pepper, 'person', row.platform, now.sender_id), row.id);
        }
        db.prepare(`UPDATE ${table} SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...columns.map((c) => lock(table, c, row.id, now[c])), row.id);
        n++;
      }
    }
    const kept = db.prepare("SELECT value FROM social_meta WHERE name = 'pepper'").get();
    if (!String(kept.value).startsWith(start.slice(0, -1))) {
      db.prepare("UPDATE social_meta SET value = ? WHERE name = 'pepper'").run(seal(pepper.toString('base64'), 'social_meta pepper'));
      n++;
    }
    // Two people pressing at once could make two of these for one message.
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'idx_social_approvals_one'").get()) {
      db.exec(`
        DELETE FROM social_approvals WHERE rowid NOT IN (
          SELECT rowid FROM (SELECT rowid, ROW_NUMBER() OVER (PARTITION BY message_id ORDER BY status = 'pending', created_at DESC) AS place FROM social_approvals) WHERE place = 1
        );
        CREATE UNIQUE INDEX idx_social_approvals_one ON social_approvals (message_id);
      `);
    }
    return n;
  });
  // What was readable stays in the free pages of the file until it is written again.
  if (changed) db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
}

export function getDb() {
  return dbInstance || initDb();
}

export function closeDb() {
  if (dbInstance) {
    try { dbInstance.close(); } catch { /* ignore */ }
    dbInstance = null;
    dbFilePath = '';
    pepper = null;
  }
}

/** Who did what. No text of customers in here. */
export function logAudit(actor, action, targetId = '', details = '') {
  const id = newId('aud');
  getDb().prepare('INSERT INTO social_audit (id, actor, action, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, plain(actor, 120), plain(action, 80), plain(targetId, 120), lock('social_audit', 'details', id, sanitizeForLog(details, 600)), iso());
}
export function listAudit(limit = 50) {
  return getDb().prepare('SELECT * FROM social_audit ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit)
    .map((r) => ({ actor: String(r.actor), action: String(r.action), targetId: String(r.target_id), details: read('social_audit', 'details', r), createdAt: String(r.created_at) }));
}

export function insertMessage(msg) {
  const db = getDb();
  const id = msg.id || newId('msg');
  const now = iso();
  const seen = msg.externalId ? fingerprint(pepper, 'message', msg.platform, msg.externalId) : '';
  const l = (column, text) => lock('social_messages', column, id, text);
  const done = db.prepare(`
    INSERT INTO social_messages
      (id, platform, kind, external_id, sender_key, sender_id, sender_handle, thread_id, incoming_text,
       language, intent, urgent, draft_reply, final_reply, status, provider_response, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT DO NOTHING
  `).run(
    id,
    msg.platform,
    msg.kind || 'dm',
    seen,
    msg.senderId ? fingerprint(pepper, 'person', msg.platform, msg.senderId) : '',
    l('sender_id', plain(msg.senderId, 200)),
    l('sender_handle', plain(msg.senderHandle, 120)),
    l('thread_id', plain(msg.threadId, 300)),
    l('incoming_text', sanitizeForLog(msg.incomingText, 2000)),
    msg.language || 'en',
    msg.intent || 'general',
    msg.urgent ? 1 : 0,
    l('draft_reply', plain(msg.draftReply, 1000)),
    l('final_reply', plain(msg.finalReply, 1000)),
    msg.status || 'queued',
    l('provider_response', sanitizeForLog(msg.providerResponse, 600)),
    now,
    now
  );
  if (Number(done.changes) === 1) return { duplicate: false, message: getMessage(id) };
  const existing = db.prepare('SELECT * FROM social_messages WHERE platform = ? AND external_id = ?').get(msg.platform, seen);
  return { duplicate: true, message: existing ? mapMessage(existing) : null };
}

const COLUMNS = {
  language: 'language', intent: 'intent', urgent: 'urgent', auto: 'auto', draftReply: 'draft_reply', finalReply: 'final_reply',
  status: 'status', slackChannel: 'slack_channel', slackTs: 'slack_ts', providerResponse: 'provider_response'
};
/** With `from` it only happens when the message still has that status, and gives null when somebody was first. */
export function updateMessage(id, patch, from) {
  const fields = [];
  const values = [];
  for (const [key, column] of Object.entries(COLUMNS)) {
    if (patch[key] === undefined) continue;
    fields.push(`${column} = ?`);
    if (key === 'urgent' || key === 'auto') values.push(patch[key] ? 1 : 0);
    else if (LOCKED.social_messages.includes(column)) values.push(lock('social_messages', column, id, key === 'providerResponse' ? sanitizeForLog(patch[key], 600) : plain(patch[key], 1000)));
    else values.push(String(patch[key]));
  }
  if (!fields.length) return getMessage(id);
  const done = getDb().prepare(`UPDATE social_messages SET ${fields.join(', ')}, updated_at = ? WHERE id = ?${from ? ' AND status = ?' : ''}`).run(...values, iso(), id, ...(from ? [from] : []));
  return Number(done.changes) === 1 ? getMessage(id) : null;
}

export function getMessage(id) {
  const row = getDb().prepare('SELECT * FROM social_messages WHERE id = ?').get(id);
  return row ? mapMessage(row) : null;
}

export function listMessages(limit = 60) {
  return getDb().prepare('SELECT * FROM social_messages ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit).map(mapMessage);
}

/** How many answers went out by themselves since a moment: to one person, or to everybody. */
export function countAutomatic(sinceMs, messageId = '') {
  const db = getDb();
  const counted = "auto = 1 AND status IN ('sending', 'sent', 'test_logged') AND created_at >= ?";
  if (!messageId) return Number(db.prepare(`SELECT COUNT(*) AS c FROM social_messages WHERE ${counted}`).get(iso(sinceMs)).c);
  const who = String(db.prepare('SELECT sender_key FROM social_messages WHERE id = ?').get(messageId)?.sender_key || '');
  return who ? Number(db.prepare(`SELECT COUNT(*) AS c FROM social_messages WHERE ${counted} AND sender_key = ?`).get(iso(sinceMs), who).c) : 0;
}

export function enqueueJob(messageId, maxAttempts = 4) {
  const id = newId('job');
  const now = iso();
  getDb().prepare(`
    INSERT INTO social_jobs (id, message_id, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at)
    VALUES (?, ?, 'pending', 0, ?, ?, '', ?, ?)
  `).run(id, messageId, maxAttempts, now, now, now);
  return id;
}

export function claimDueJobs(limit = 10) {
  const now = iso();
  return getDb().prepare(`
    UPDATE social_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ?
    WHERE status = 'pending' AND id IN (SELECT id FROM social_jobs WHERE status = 'pending' AND next_run_at <= ? ORDER BY created_at, rowid LIMIT ?)
    RETURNING id, message_id, attempts, max_attempts
  `).all(now, now, limit).map((row) => ({ id: String(row.id), messageId: String(row.message_id), attempts: Number(row.attempts), maxAttempts: Number(row.max_attempts) }));
}

export function finishJob(jobId, ok, errorMsg = '', retryDelayMs = 0) {
  const db = getDb();
  if (ok) {
    db.prepare("UPDATE social_jobs SET status = 'done', last_error = '', updated_at = ? WHERE id = ?").run(iso(), jobId);
    return;
  }
  db.prepare(`
    UPDATE social_jobs SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'pending' END, next_run_at = ?, last_error = ?, updated_at = ? WHERE id = ?
  `).run(iso(Date.now() + retryDelayMs), sanitizeForLog(errorMsg, 300), iso(), jobId);
}

/** One for each message. When there is one already, that one waits again, with the reason why. */
export function createApproval({ messageId, slackChannel = '', note = '' }) {
  const db = getDb();
  const old = db.prepare('SELECT id FROM social_approvals WHERE message_id = ?').get(messageId);
  const id = String(old?.id || newId('apr'));
  if (old) db.prepare("UPDATE social_approvals SET status = 'pending', decided_by = '', decided_at = NULL, note = ? WHERE id = ?").run(lock('social_approvals', 'note', id, plain(note, 400)), id);
  else {
    db.prepare("INSERT INTO social_approvals (id, message_id, slack_channel, status, note, created_at) VALUES (?, ?, ?, 'pending', ?, ?)")
      .run(id, messageId, slackChannel, lock('social_approvals', 'note', id, plain(note, 400)), iso());
  }
  return getApproval(id);
}

const APPROVAL = `
  SELECT a.*, m.platform, m.kind, m.sender_handle, m.incoming_text, m.language, m.intent, m.urgent, m.draft_reply, m.status AS message_status, m.created_at AS received_at
  FROM social_approvals a JOIN social_messages m ON m.id = a.message_id`;
export function getApproval(id) {
  const row = getDb().prepare(`${APPROVAL} WHERE a.id = ?`).get(id);
  return row ? mapApproval(row) : null;
}

/** What waits comes first, the oldest on top. */
export function listApprovals(limit = 50) {
  return getDb().prepare(`${APPROVAL} ORDER BY a.status <> 'pending', CASE WHEN a.status = 'pending' THEN a.created_at END, a.created_at DESC LIMIT ?`).all(limit).map(mapApproval);
}

/** Only the first one who decides gets it: null when somebody else was first. */
export function claimApproval(id, { status, decidedBy, editedReply = '' }) {
  const done = getDb().prepare("UPDATE social_approvals SET status = ?, decided_by = ?, decided_at = ?, edited_reply = ?, note = '' WHERE id = ? AND status = 'pending'")
    .run(status, plain(decidedBy, 120), iso(), lock('social_approvals', 'edited_reply', id, plain(editedReply, 1000)), id);
  return Number(done.changes) === 1 ? getApproval(id) : null;
}
export function setApproval(id, patch) {
  const db = getDb();
  if (patch.status) db.prepare('UPDATE social_approvals SET status = ? WHERE id = ?').run(patch.status, id);
  if (patch.slackTs !== undefined) db.prepare('UPDATE social_approvals SET slack_ts = ?, slack_channel = ? WHERE id = ?').run(patch.slackTs, patch.slackChannel, id);
  return getApproval(id);
}

/** What was busy when the server stopped. Nobody knows whether those answers arrived, so a person looks first. */
export function pickUpAfterStop(note) {
  const db = getDb();
  return together(db, () => {
    const unsure = db.prepare("SELECT id FROM social_messages WHERE status = 'sending'").all().map((r) => String(r.id));
    for (const id of unsure) {
      updateMessage(id, { status: 'pending_approval' });
      createApproval({ messageId: id, slackChannel: getMessage(id).slackChannel || 'customer-support', note });
    }
    db.prepare("UPDATE social_approvals SET status = 'pending', decided_by = '', decided_at = NULL WHERE status = 'sending'").run();
    db.prepare("UPDATE social_jobs SET status = 'pending', next_run_at = ?, updated_at = ? WHERE status = 'processing'").run(iso(), iso());
    return unsure.length;
  });
}

const kept = (name, usual) => Math.max(1, Number(process.env[name]) || usual) * DAY;
/** Nothing stays longer than it is needed for. */
export function tidy() {
  const db = getDb();
  const drop = (sql, ...args) => Number(db.prepare(sql).run(...args).changes);
  const gone = {
    spam: drop("DELETE FROM social_messages WHERE status = 'spam_blocked' AND created_at < ?", iso(Date.now() - kept('KEEP_SPAM_DAYS', 14))),
    messages: drop('DELETE FROM social_messages WHERE created_at < ?', iso(Date.now() - kept('KEEP_MESSAGES_DAYS', 90))),
    audit: drop('DELETE FROM social_audit WHERE created_at < ?', iso(Date.now() - kept('KEEP_AUDIT_DAYS', 180))),
    jobs: drop("DELETE FROM social_jobs WHERE status = 'done' AND updated_at < ?", iso(Date.now() - 7 * DAY)),
    backups: drop('DELETE FROM social_backups WHERE at < ?', iso(Date.now() - 90 * DAY))
  };
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  return gone;
}

export function getVerifiedStats() {
  const db = getDb();
  const groups = (sql) => Object.fromEntries(db.prepare(sql).all().map((r) => [String(r.name), Number(r.c)]));
  const messages = groups('SELECT status AS name, COUNT(*) AS c FROM social_messages GROUP BY status');
  const jobs = groups('SELECT status AS name, COUNT(*) AS c FROM social_jobs GROUP BY status');
  return {
    verifiedAt: iso(),
    totalMessages: Object.values(messages).reduce((sum, n) => sum + n, 0),
    sentReplies: messages.sent || 0,
    testLoggedReplies: messages.test_logged || 0,
    pendingApprovals: Number(db.prepare("SELECT COUNT(*) AS c FROM social_approvals WHERE status = 'pending'").get().c),
    spamBlocked: messages.spam_blocked || 0,
    rejectedReplies: messages.rejected || 0,
    failedMessages: messages.failed || 0,
    queuePending: (jobs.pending || 0) + (jobs.processing || 0),
    queueDeadLetter: jobs.dead_letter || 0,
    byPlatform: groups('SELECT platform AS name, COUNT(*) AS c FROM social_messages GROUP BY platform ORDER BY c DESC'),
    byIntent: groups('SELECT intent AS name, COUNT(*) AS c FROM social_messages GROUP BY intent ORDER BY c DESC'),
    byLanguage: groups('SELECT language AS name, COUNT(*) AS c FROM social_messages GROUP BY language ORDER BY c DESC')
  };
}

export function noteBackup(entry) {
  getDb().prepare(`
    INSERT INTO social_backups (file, at, bytes, messages, places, error) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (file) DO UPDATE SET places = excluded.places, error = excluded.error
  `).run(entry.file, entry.at || iso(), entry.bytes || 0, entry.messages || 0, JSON.stringify(entry.places || {}), plain(entry.error, 300));
}
export function listBackups(limit = 5) {
  return getDb().prepare('SELECT * FROM social_backups ORDER BY at DESC LIMIT ?').all(limit)
    .map((r) => ({ file: String(r.file), at: String(r.at), bytes: Number(r.bytes), messages: Number(r.messages), places: JSON.parse(String(r.places)), error: String(r.error) }));
}

function mapMessage(r) {
  const l = (column) => read('social_messages', column, r);
  return {
    id: String(r.id),
    platform: String(r.platform),
    kind: String(r.kind),
    senderId: l('sender_id'),
    senderHandle: l('sender_handle'),
    threadId: l('thread_id'),
    incomingText: l('incoming_text'),
    language: String(r.language),
    intent: String(r.intent),
    urgent: Number(r.urgent) === 1,
    auto: Number(r.auto) === 1,
    draftReply: l('draft_reply'),
    finalReply: l('final_reply'),
    status: String(r.status),
    slackChannel: String(r.slack_channel),
    slackTs: String(r.slack_ts),
    providerResponse: l('provider_response'),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function mapApproval(r) {
  const of = (column) => open(r[column], about('social_messages', column, r.message_id));
  return {
    id: String(r.id),
    messageId: String(r.message_id),
    slackChannel: String(r.slack_channel),
    slackTs: String(r.slack_ts),
    status: String(r.status),
    decidedBy: String(r.decided_by),
    decidedAt: r.decided_at ? String(r.decided_at) : null,
    editedReply: read('social_approvals', 'edited_reply', r),
    note: read('social_approvals', 'note', r),
    createdAt: String(r.created_at),
    receivedAt: String(r.received_at),
    platform: String(r.platform),
    kind: String(r.kind),
    senderHandle: of('sender_handle'),
    incomingText: of('incoming_text'),
    language: String(r.language),
    intent: String(r.intent),
    urgent: Number(r.urgent) === 1,
    draftReply: of('draft_reply'),
    messageStatus: String(r.message_status)
  };
}
