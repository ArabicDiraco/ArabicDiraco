import type { Client, InValue, Row } from '@libsql/client';
import { endEveryPass } from './adminDoor';
import { loud, sendAlarm } from './alarm';
import { stopPhones } from './cloudDropbox';
import { revokeUserApiKey } from './cloudStore';
import { openDb } from './db';
import { triedFrom } from './firewall';
import { visitor } from './limit';
import { notify } from './notices';
import { EVENTS, LEVELS, listEvents, note, onEvent, type EventKind, type Level, type SecurityEvent } from './securityLog';
import { endDevices, lastSignIns } from './sessions';
import { keepOut, shutByItself } from './shutOut';

/**
 * One line in the security log rarely says much. Here lines that belong together become an incident: what is going on, how bad it is, what the
 * server did about it by itself, and what a person has to do now. The lines are copied into it, so they are still there when the log is
 * cleaned up. Whatever is done about it is written down as well.
 *
 * What the server does by itself can be undone, and never touches a line, a payment or a whole group of customers: it shuts out one
 * address, or it signs out one person who can sign in again.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** More lines say nothing new. The incident keeps counting. */
const MOST_LINES = 200;
const QUIET_FOR = 30 * DAY;

type Part = 'who' | 'address' | 'target';
type Does = 'shut-out' | 'end-member' | 'end-admin';
interface Rule {
  on: EventKind[];
  /** What the lines have in common. Without it, all of them count together. */
  by?: Part;
  minutes: number;
  /** Whether these lines are enough. */
  enough: (events: SecurityEvent[]) => boolean;
  only?: (e: SecurityEvent) => boolean;
  level: Level;
  /** `{who}` is what they have in common. */
  title: string;
  /** What a person does now, in this order. */
  todo: string[];
  does?: Does;
}

const times = (n: number) => (events: SecurityEvent[]): boolean => events.length >= n;
const different = (what: Part | 'kind', n: number) => (events: SecurityEvent[]): boolean => new Set(events.map((e) => e[what]).filter(Boolean)).size >= n;
/** One line is enough. */
const at = (on: EventKind, by: Part | undefined, level: Level, title: string, todo: string[], does?: Does): Rule => ({ on: [on], by, minutes: 60, enough: times(1), level, title, todo, does });

const NEW_PASSWORD = 'Change the password under Users, and use one that isn’t used anywhere else.';
/** What does harm when somebody does a lot of it. */
const HARD = new Set(['DELETE_CUSTOMER', 'DELETE_SIM', 'DELETE_SUBSCRIBER', 'REFUND', 'DELETE_PLAN', 'cloud.user.ban', 'cloud.item.delete', 'FIREWALL_OPEN']);

export const RULES: Record<string, Rule> = {
  // ── Admin ──
  'admin-second-step': {
    on: ['admin.wrong-code', 'admin.code-guess'], by: 'who', minutes: 60, enough: times(3), level: 'high',
    title: 'Somebody has the password of {who} and gets the second step wrong',
    todo: ['Ask {who} whether that was them.', `If it wasn’t: ${NEW_PASSWORD}`, 'Look for viruses on the computers where they typed it.']
  },
  'admin-passwords': {
    on: ['admin.wrong-password'], by: 'address', minutes: 60, enough: (e) => times(10)(e) || different('who', 4)(e), level: 'high',
    title: 'Passwords for Admin are being tried from {who}',
    todo: ['Look whether it’s a colleague who forgot their password.', 'If it isn’t, there is nothing to do as long as nobody gets in. A passkey or code is always needed too.'],
    does: 'shut-out'
  },
  'admin-closed': at('admin.closed', 'who', 'high', 'Too many wrong passwords were tried for {who}', ['Ask {who} whether that was them.', 'They can still come in with a browser they used before. New ones have to wait an hour.']),
  'admin-stolen': at('admin.moved', 'who', 'critical', 'The sign-in of {who} for Admin was used on another device', [
    'Call {who}. Their computer probably has a virus, or somebody else can use it.', `Don’t let them come in from that computer again before it’s clean. ${NEW_PASSWORD}`,
    'Look under Log at what was done in their name, and put it right.'
  ], 'end-admin'),
  'admin-recovery': at('admin.recovery', 'who', 'high', '{who} came in with a recovery code', ['Ask {who} whether that was them.', 'If it wasn’t: take away their second step on the page Administrators, and change their password.']),
  'admin-reset': at('admin.reset', 'who', 'high', '{who} took away the second step of another administrator', ['Ask {who} whether that was right.']),
  'admin-new-device': at('admin.new-device', 'who', 'medium', '{who} came into Admin with a new kind of device', ['Ask {who} whether that was them.', 'If it wasn’t: sign them out on the page Administrators, and change their password.']),
  'admin-outsider': at('admin.not-allowed', 'who', 'medium', '{who} tried to use Admin without being an administrator', ['Ask {who} what they were looking for.']),
  'admin-link': at('admin.wrong-link', undefined, 'high', 'Somebody asked the site for Admin’s data without going through Admin', [
    'Did you just change ADMIN_LINK_SECRET? Then make it the same on both servers.', 'Otherwise somebody has a key of an administrator. Sign everybody out on the page Administrators, and change their passwords.'
  ]),
  'admin-much': {
    on: ['admin.audit'], by: 'who', minutes: 10, enough: times(15), only: (e) => HARD.has(String(e.details.action)), level: 'high',
    title: '{who} deletes or pays back a lot in a short time',
    todo: ['Call {who} and ask whether that’s them.', 'If it isn’t: take away their second step on the page Administrators.', 'Put back what was lost from a backup.'],
    does: 'end-admin'
  },
  'admin-sim-keys': {
    on: ['admin.audit'], by: 'who', minutes: 60, enough: times(5), only: (e) => e.details.action === 'SHOW_SIM_KEYS', level: 'high',
    title: '{who} looks at the secret keys of one SIM after another',
    todo: ['Ask {who} why. With those keys somebody can copy a SIM.', 'If there is no good reason: block those SIMs and give the customers new ones.'],
    does: 'end-admin'
  },
  // ── Customers ──
  'member-copied': {
    on: ['member.copied', 'member.moved'], by: 'who', minutes: 24 * 60, enough: times(2), level: 'high',
    title: 'The sign-in of a customer keeps being copied',
    todo: ['Tell them. Their phone or computer probably has a virus, or somebody else can use it.'],
    does: 'end-member'
  },
  'members-copied': {
    on: ['member.copied', 'member.moved'], minutes: 60, enough: different('who', 3), level: 'critical',
    title: 'Sign-ins of several customers were copied',
    todo: [
      'Something leaks them. Look whether you just changed something on the server, or in the texts and pictures of the site.', 'If you can’t find it within the hour: set a new SESSION_SECRET and start the site again. Everybody then has to sign in once more.',
      'Find out what was seen, because customers may have to be told.'
    ]
  },
  'member-devices': {
    on: ['member.new-device'], by: 'who', minutes: 24 * 60, enough: times(4), level: 'medium',
    title: 'A customer signs in on one new device after another',
    todo: ['Ask them whether that’s them. They may be giving their account to others, or somebody else may be in it.']
  },
  'one-address': {
    on: ['member.new-device'], by: 'address', minutes: 60, enough: different('who', 8), level: 'medium',
    title: 'Many customers sign in on a new device from {who}',
    todo: ['It can be a mobile network or an office. It can also be a false website that passes on what customers approve.', 'Look up whose address it is. If you don’t trust it, shut it out and sign those customers out.']
  },
  'email-guessing': {
    on: ['member.email-guess'], by: 'address', minutes: 60, enough: times(3), level: 'medium',
    title: 'Codes for email addresses are being guessed from {who}', todo: ['Nothing, unless it goes on. Codes stop working after a few wrong ones.'], does: 'shut-out'
  },
  'member-flood': at('member.flood', 'who', 'medium', 'The account of a customer sends far more than a person can', ['Ask them whether they use a program. If they don’t, sign them out everywhere.']),
  // ── The site ──
  'one-burglar': {
    on: ['firewall.shut', 'firewall.flood', 'admin.wrong-password', 'admin.wrong-code', 'admin.not-allowed', 'member.email-guess', 'member.copied', 'member.moved', 'webhook.wrong-seal'],
    by: 'address', minutes: 24 * 60, enough: different('kind', 3), level: 'high',
    title: '{who} tries to get in in several ways',
    todo: ['Look at what it tried, and whether something worked.', 'Look up whose address it is. You can report it to that provider.'],
    does: 'shut-out'
  },
  brake: at('firewall.brake', undefined, 'high', 'So many addresses tried to break in that the server stopped shutting them out', [
    'Look on the page Firewall at what they ask for. The site still refuses all of it.', 'If the site gets slow, turn on “I’m under attack” at Cloudflare.'
  ]),
  attack: at('firewall.attack', undefined, 'high', 'Far more is refused than on other days, so the site is probably under attack', [
    'Look whether the site still works well for you.', 'If it’s slow, turn on “I’m under attack” at Cloudflare.', 'Are many of them real visitors? Then look on the page Firewall at what goes wrong for them.'
  ]),
  webhooks: {
    on: ['webhook.wrong-seal'], minutes: 24 * 60, enough: times(3), level: 'high',
    title: 'Reports from Stripe, Slack or a supplier have a wrong signature',
    todo: [
      'Look below who they say they are.', 'Stripe: look there, under Webhooks, whether calls to your site fail. Then STRIPE_WEBHOOK_SECRET is wrong and payments aren’t noticed.',
      'A supplier or Slack: look whether its secret on the server is still the right one.', 'If the secrets are right, somebody is trying it. The site refuses it, so there is nothing to do.'
    ]
  },
  // ── Suppliers ──
  'supplier-money': {
    on: ['supplier.low', 'supplier.empty'], by: 'target', minutes: 60, enough: times(1), level: 'high',
    title: 'The money at {who} is almost gone',
    todo: ['Add money to the wallet in the partner portal of {who}. Without it nobody gets a new eSIM from there.', 'What waits for it goes on by itself after that. To be warned earlier, change the amount on the page Suppliers.']
  },
  'supplier-failed': at('supplier.failed', 'target', 'high', 'The customer of order {who} paid and is still waiting for the supplier', [
    'Look on the page Suppliers at what went wrong. The server keeps trying for two days.', 'Can’t it be solved? Write to the customer, or pay them back on the page Orders.'
  ]),
  'supplier-keys': at('supplier.keys', 'who', 'medium', '{who} changed the keys of a supplier', ['Ask {who} whether that was right.', 'If it wasn’t: change the keys at the supplier too, and take away their second step on the page Administrators.']),
  damage: {
    on: ['cloud.damaged', 'data.damaged'], minutes: 24 * 60, enough: times(1), level: 'high',
    title: 'Stored data was changed outside the site',
    todo: ['It wasn’t given out. Look below at what it is.', 'Is the disk breaking? Then move the site to another server.', 'Get the file or the database back from a backup from before that moment.']
  },
  changed: at('site.changed', undefined, 'critical', 'Files of the site were changed while it was running', [
    'Did somebody just put a new version over the old one? Then start the site again.', 'Otherwise somebody is on the server. Take it off the internet, keep the disk as it is, and build a new server from a backup.', 'Change every password and key that was on it.'
  ]),
  log: at('log.broken', undefined, 'critical', 'Lines of the security log were changed or removed', [
    'Somebody who does this has something to hide, and can get into the database.', 'Compare it with the lines in your log system outside the server, if you have one.', 'Look who can get on the server, and change the passwords.'
  ]),
  errors: at('site.errors', undefined, 'high', 'The site goes wrong for many visitors', ['Look in the log of the server for what goes wrong.', 'Did you just put a new version live? Then go back to the one before.']),
  disk: at('site.disk', undefined, 'high', 'The disk of the site is almost full', ['Make it larger, or remove what isn’t needed. A full disk stops orders.']),
  'backup-failed': {
    on: ['backup.failed'], minutes: 24 * 60, enough: times(2), level: 'high',
    title: 'Backups fail', todo: ['Look on the page Backups at what went wrong.']
  },
  'backup-late': at('backup.late', undefined, 'high', 'There is no recent backup that works', ['Look on the page Backups at what went wrong.']),
  'backup-gone': at('backup.gone', undefined, 'critical', 'Backups are gone from the place where they were kept', [
    'Did somebody remove them on purpose? Then all is well.', 'Otherwise somebody wants to make sure that you can’t go back. Change the key of that storage, and look who can get on the server.', 'Make a new backup in another place right away.'
  ]),
  'backup-key': at('backup.key', undefined, 'high', 'Backups are locked for another key from now on', ['Did one of you do that? Then keep the new key file safe.', 'If nobody did, somebody else is in Admin. Make a new key and sign everybody out.']),
  restored: at('backup.restored', undefined, 'high', 'The site was put back from a backup', ['Look in Stripe and at the supplier for orders from after that backup.']),
  'alarm-failed': at('alarm.failed', undefined, 'medium', 'An alarm didn’t arrive', ['Send a test on this page, and set right what it says.'])
};

/** For something that is bad by itself and has no rule yet. */
const other = (e: SecurityEvent): Rule | null =>
  loudEnough(e.level) && !Object.values(RULES).some((r) => r.on.includes(e.kind as EventKind)) ? at(e.kind as EventKind, e.who ? 'who' : undefined, e.level, EVENTS[e.kind as EventKind]?.[1] ?? e.kind, []) : null;
const loudEnough = (level: Level): boolean => LEVELS.indexOf(level) >= LEVELS.indexOf('high');
const worst = (levels: Level[]): Level => levels.reduce((a, b) => (LEVELS.indexOf(b) > LEVELS.indexOf(a) ? b : a), 'info' as Level);

// ─── Keeping them ───────────────────────────────────────────────────────────

let ready: Promise<unknown> | null = null;
async function db(): Promise<Client> {
  const client = await openDb();
  await (ready ??= client.batch(
    [
      `CREATE TABLE IF NOT EXISTS telebey_incidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT, rule TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', level TEXT NOT NULL, title TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'open', opened_at TEXT NOT NULL, last_at TEXT NOT NULL, events INTEGER NOT NULL DEFAULT 0, last_event INTEGER NOT NULL DEFAULT 0,
        looked_by TEXT NOT NULL DEFAULT '', closed_at TEXT, closed_by TEXT NOT NULL DEFAULT '', outcome TEXT NOT NULL DEFAULT '', quiet_until TEXT, asked_again INTEGER NOT NULL DEFAULT 0
      )`,
      "CREATE UNIQUE INDEX IF NOT EXISTS telebey_incidents_open ON telebey_incidents (rule, subject) WHERE state <> 'closed'",
      `CREATE TABLE IF NOT EXISTS telebey_incident_lines (
        id INTEGER PRIMARY KEY AUTOINCREMENT, incident INTEGER NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '',
        n INTEGER, event TEXT
      )`,
      'CREATE UNIQUE INDEX IF NOT EXISTS telebey_incident_lines_event ON telebey_incident_lines (incident, n)',
      'CREATE INDEX IF NOT EXISTS telebey_incidents_state ON telebey_incidents (state, last_at)'
    ],
    'write'
  ).catch((err) => {
    ready = null;
    throw err;
  }));
  return client;
}
const run = async (sql: string, args: InValue[] = []) => (await db()).execute({ sql, args });
const iso = (time = Date.now()): string => new Date(time).toISOString();

type LineKind = 'event' | 'did' | 'note' | 'state' | 'proof';
const addLine = (incident: number, kind: LineKind, who: string, text: string) =>
  run('INSERT INTO telebey_incident_lines (incident, at, kind, who, text) VALUES (?, ?, ?, ?, ?)', [incident, iso(), kind, who, text.slice(0, 4000)]);

async function addEvents(incident: number, events: SecurityEvent[]): Promise<void> {
  const client = await db();
  const have = Number((await client.execute({ sql: "SELECT COUNT(*) AS n FROM telebey_incident_lines WHERE incident = ? AND kind = 'event'", args: [incident] })).rows[0].n);
  const room = events.slice(0, Math.max(0, MOST_LINES - have));
  if (!room.length) return;
  await client.batch(
    room.map((e) => ({ sql: "INSERT OR IGNORE INTO telebey_incident_lines (incident, at, kind, who, n, event) VALUES (?, ?, 'event', ?, ?, ?)", args: [incident, e.at, e.who, e.n, JSON.stringify(e)] })),
    'write'
  );
}

/** What else we know right now, and maybe not any more tomorrow. */
async function keepProof(incident: number, events: SecurityEvent[]): Promise<void> {
  const address = events.find((e) => e.address)?.address;
  const tried = address ? triedFrom(address) : [];
  if (tried.length) await addLine(incident, 'proof', 'the server', `What ${address} asked for before this:\n${tried.map((t) => `${t.at} ${t.method} ${t.path}`).join('\n')}`);
  for (const who of new Set(events.map((e) => e.who).filter(isMember).slice(0, 5))) {
    const signIns = await lastSignIns(who);
    if (signIns.length) await addLine(incident, 'proof', 'the server', `Where ${who} signed in:\n${signIns.join('\n')}`);
  }
}

// ─── From lines to incidents ────────────────────────────────────────────────

const SERVER = 'the server';
export const isMember = (who: string): boolean => who.startsWith('authentic:');
const isLocal = (address: string): boolean => visitor({ request: new Request('http://x'), getClientAddress: () => address }).local;
const fill = (text: string, who: string): string => text.replaceAll('{who}', who || 'somebody');

async function follow(id: string, rule: Rule, e: SecurityEvent): Promise<void> {
  if (rule.only && !rule.only(e)) return;
  const subject = rule.by ? e[rule.by] : '';
  // Behind a proxy that doesn't pass addresses on, everybody has the same one, so it says nothing.
  if (rule.by && (!subject || (rule.by === 'address' && isLocal(subject)))) return;

  const last = (await run('SELECT * FROM telebey_incidents WHERE rule = ? AND subject = ? ORDER BY id DESC LIMIT 1', [id, subject])).rows[0];
  if (last && last.state !== 'closed') return more(last, e);
  if (last?.quiet_until && String(last.quiet_until) > e.at) return;

  const since = [iso(Date.parse(e.at) - rule.minutes * MINUTE), String(last?.closed_at ?? '')].sort().pop()!;
  const found = await listEvents({ kinds: rule.on, since, until: e.at, limit: 1000, ...(rule.by && { [rule.by]: subject }) });
  const events = found.filter((x) => !rule.only || rule.only(x)).reverse();
  if (!rule.enough(events)) return;

  const title = fill(rule.title, subject);
  const level = worst([rule.level, ...events.map((x) => x.level)]);
  const res = await run('INSERT OR IGNORE INTO telebey_incidents (rule, subject, level, title, opened_at, last_at, events, last_event) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    id, subject, level, title, iso(), e.at, events.length, e.n
  ]);
  // Another server on the same database was first.
  if (!res.rowsAffected) return;
  const incident = Number(res.lastInsertRowid);
  await addEvents(incident, events);
  await keepProof(incident, events);
  await note('incident.opened', { target: `incident ${incident}`, details: { rule: id, level, title } });
  const did = await act(incident, rule, subject, title);
  if (loud(level) && id !== 'alarm-failed') await wake(incident, level, title, rule, subject, did);
}

/** The next line of one that is open. */
async function more(row: Row, e: SecurityEvent): Promise<void> {
  const id = Number(row.id);
  if (e.n <= Number(row.last_event)) return;
  const before = String(row.level) as Level;
  const level = worst([before, e.level]);
  await run('UPDATE telebey_incidents SET last_at = ?, events = events + 1, last_event = ?, level = ? WHERE id = ?', [e.at, e.n, level, id]);
  await addEvents(id, [e]);
  const rule = RULES[String(row.rule)];
  if (level === before || !rule) return;
  await addLine(id, 'state', SERVER, `It got worse: ${level}.`);
  if (loud(level)) await wake(id, level, String(row.title), rule, String(row.subject), []);
}

async function act(incident: number, rule: Rule, subject: string, title: string): Promise<string[]> {
  if (!rule.does) return [];
  try {
    const text = rule.does === 'shut-out' ? (await shutByItself(subject, title)).text : rule.does === 'end-admin' ? await signOutAdmin(subject) : await signOutMember(subject, incident);
    await did(incident, SERVER, text);
    return [text];
  } catch (err) {
    console.error('[incidents]', err);
    await did(incident, SERVER, 'The server wanted to do something about it, and that didn’t work. Do it by hand.');
    return [];
  }
}
async function did(incident: number, who: string, text: string): Promise<void> {
  await addLine(incident, 'did', who, text);
  await note('incident.did', { who: who === SERVER ? '' : who, target: `incident ${incident}`, details: { what: text } });
}

async function signOutAdmin(name: string): Promise<string> {
  const n = await endEveryPass(name);
  return n ? `${name} is signed out of Admin everywhere, and has to do both steps again.` : `${name} wasn’t signed in to Admin any more.`;
}
let endedLately: number[] = [];
/** Also what gets in without a sign-in, such as a key for programs. */
async function signOutMember(userId: string, incident: number, byHand = false): Promise<string> {
  const now = Date.now();
  endedLately = endedLately.filter((t) => t > now - HOUR);
  if (!byHand && endedLately.length >= 20) return `${userId} wasn’t signed out, because the server did that with 20 customers this hour already.`;
  endedLately.push(now);
  await Promise.all([stopPhones(userId), revokeUserApiKey(userId)]);
  const n = await endDevices(userId, { why: 'alarm' });
  await notify({ userId, userEmail: '' }, 'safety', {}, `safety:${incident}:${now}`);
  return `${userId} is signed out on ${n} ${n === 1 ? 'device' : 'devices'}, and can sign in again.`;
}

async function wake(incident: number, level: Level, title: string, rule: Rule, subject: string, done: string[]): Promise<void> {
  await sendAlarm({ title, level, incident, done, todo: rule.todo.map((t) => fill(t, subject)) });
}

let line: Promise<void> = Promise.resolve();
/** One by one, or two lines at once would open the same incident twice. */
function take(e: SecurityEvent): Promise<void> {
  line = line.then(async () => {
    const own = other(e);
    if (own) await follow(e.kind, own, e);
    for (const [id, rule] of Object.entries(RULES)) if (rule.on.includes(e.kind as EventKind)) await follow(id, rule, e);
  }).catch((err) => console.error('[incidents]', err));
  return line;
}
let started = false;
export function startIncidents(): void {
  if (started) return;
  started = true;
  onEvent(take);
}

/** Once more for a bad one that nobody looked at within an hour. And the small ones that nothing followed on go by themselves. */
export async function tidyIncidents(): Promise<void> {
  const { rows } = await run("SELECT * FROM telebey_incidents WHERE state = 'open' AND asked_again = 0 AND level = 'critical' AND opened_at < ?", [iso(Date.now() - HOUR)]);
  for (const r of rows) {
    const { rowsAffected } = await run('UPDATE telebey_incidents SET asked_again = 1 WHERE id = ? AND asked_again = 0', [r.id]);
    const rule = RULES[String(r.rule)];
    if (rowsAffected) await wake(Number(r.id), 'critical', `Nobody looked at this yet: ${r.title}`, rule ?? { ...RULES.log, todo: [] }, String(r.subject), []);
  }
  for (const r of (await run("SELECT id FROM telebey_incidents WHERE state <> 'closed' AND level IN ('info', 'low') AND last_at < ?", [iso(Date.now() - 7 * DAY)])).rows) await close(Number(r.id), SERVER, 'over', 'Nothing followed on it.');
  // Long enough for the police and for insurance.
  const old = iso(Date.now() - 365 * DAY);
  await run("DELETE FROM telebey_incident_lines WHERE incident IN (SELECT id FROM telebey_incidents WHERE state = 'closed' AND closed_at < ?)", [old]);
  await run("DELETE FROM telebey_incidents WHERE state = 'closed' AND closed_at < ?", [old]);
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export interface Incident {
  id: number; rule: string; subject: string; level: Level; title: string; state: 'open' | 'looking' | 'closed'; openedAt: string; lastAt: string; events: number;
  lookedBy: string; closedAt: string | null; closedBy: string; outcome: string; quietUntil: string | null;
}
const toIncident = (r: Row): Incident => ({
  id: Number(r.id), rule: String(r.rule), subject: String(r.subject), level: String(r.level) as Level, title: String(r.title), state: String(r.state) as Incident['state'],
  openedAt: String(r.opened_at), lastAt: String(r.last_at), events: Number(r.events), lookedBy: String(r.looked_by), closedAt: r.closed_at ? String(r.closed_at) : null,
  closedBy: String(r.closed_by), outcome: String(r.outcome), quietUntil: r.quiet_until ? String(r.quiet_until) : null
});

/** The open ones first, the worst at the top. */
export async function listIncidents(limit = 100): Promise<Incident[]> {
  const { rows } = await run(
    `SELECT * FROM telebey_incidents ORDER BY state = 'closed', CASE WHEN state = 'closed' THEN 0 ELSE CASE level WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END END, last_at DESC LIMIT ?`,
    [limit]
  );
  return rows.map(toIncident);
}

/** How many nobody looked at yet, for the number in Admin's menu. */
export async function waitingIncidents(): Promise<{ open: number; worst: Level | null }> {
  const { rows } = await run("SELECT level FROM telebey_incidents WHERE state = 'open'");
  return { open: rows.length, worst: rows.length ? worst(rows.map((r) => String(r.level) as Level)) : null };
}

export interface IncidentLine { at: string; kind: LineKind; who: string; text: string; event: SecurityEvent | null }
/** Names for the numbers of customers, as far as we know them. */
export async function namesOf(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of new Set(ids.filter(isMember))) {
    const r = (await run('SELECT email FROM telebey_sessions WHERE user_id = ? ORDER BY seen_at DESC LIMIT 1', [id]).catch(() => ({ rows: [] as Row[] }))).rows[0];
    if (r?.email) out[id] = String(r.email);
  }
  return out;
}

export async function readIncident(id: number) {
  if (!Number.isSafeInteger(id)) return null;
  const row = (await run('SELECT * FROM telebey_incidents WHERE id = ?', [id])).rows[0];
  if (!row) return null;
  const incident = toIncident(row);
  const { rows } = await run('SELECT * FROM telebey_incident_lines WHERE incident = ? ORDER BY at, id', [id]);
  const lines: IncidentLine[] = rows.map((r) => ({ at: String(r.at), kind: String(r.kind) as LineKind, who: String(r.who), text: String(r.text), event: r.event ? (JSON.parse(String(r.event)) as SecurityEvent) : null }));
  const events = lines.flatMap((l) => (l.event ? [l.event] : []));
  const members = [...new Set(events.map((e) => e.who).filter(isMember))].slice(0, 20);
  return {
    ...incident,
    todo: (RULES[incident.rule]?.todo ?? []).map((t) => fill(t, incident.subject)),
    lines,
    /** What a person can do something about from here. */
    addresses: [...new Set(events.map((e) => e.address).filter((a) => a && !isLocal(a)))].slice(0, 20),
    members,
    administrators: [...new Set(events.filter((e) => e.kind.startsWith('admin.')).map((e) => e.who).filter((w) => w && !isMember(w)))].slice(0, 20),
    names: await namesOf(members)
  };
}

const stateLine = async (id: number, who: string, state: string, text: string): Promise<void> => void (await addLine(id, 'state', who, `${state}${text ? ` ${text}` : ''}`));

/** `over`: solved, or it stopped. `false`: nothing was wrong, so the same thing keeps quiet for a month. */
async function close(id: number, who: string, outcome: 'over' | 'false', text: string): Promise<void> {
  const quiet = outcome === 'false' ? iso(Date.now() + QUIET_FOR) : null;
  const res = await run("UPDATE telebey_incidents SET state = 'closed', closed_at = ?, closed_by = ?, outcome = ?, quiet_until = CASE WHEN subject <> '' THEN ? END WHERE id = ? AND state <> 'closed'", [iso(), who, outcome, quiet, id]);
  if (!res.rowsAffected) return;
  await stateLine(id, who, outcome === 'false' ? 'Closed: nothing was wrong.' : 'Closed.', text);
  await note('incident.closed', { who: who === SERVER ? '' : who, target: `incident ${id}`, details: { outcome: outcome === 'false' ? 'nothing was wrong' : 'solved', text } });
}

export interface Doing { action?: string; text?: string; outcome?: string; value?: string; hours?: number }
/** What an administrator does with it. All of it ends up in the incident and in the log. */
export async function handleIncident(id: number, who: string, { action, text = '', outcome, value = '', hours = 24 }: Doing): Promise<boolean> {
  const found = await readIncident(id);
  if (!found) return false;
  const words = text.trim().slice(0, 2000);
  const known = (list: string[]): string => {
    if (!list.includes(value)) throw new Error('That isn’t part of this incident.');
    return value;
  };
  switch (action) {
    case 'look':
      if ((await run("UPDATE telebey_incidents SET state = 'looking', looked_by = ? WHERE id = ? AND state = 'open'", [who, id])).rowsAffected) await stateLine(id, who, 'Is looking into it.', '');
      break;
    case 'note':
      if (!words) throw new Error('Write something first.');
      await addLine(id, 'note', who, words);
      break;
    case 'close': await close(id, who, outcome === 'false' ? 'false' : 'over', words); break;
    case 'open':
      if ((await run("UPDATE telebey_incidents SET state = 'looking', looked_by = ?, closed_at = NULL, quiet_until = NULL, outcome = '' WHERE id = ? AND state = 'closed' AND NOT EXISTS (SELECT 1 FROM telebey_incidents o WHERE o.rule = telebey_incidents.rule AND o.subject = telebey_incidents.subject AND o.state <> 'closed')", [who, id])).rowsAffected) await stateLine(id, who, 'Opened again.', '');
      else throw new Error('There is a newer one about the same thing.');
      break;
    case 'shut-out': await did(id, who, `${await keepOut(known(found.addresses), hours, found.title)} is shut out${hours ? ` for ${hours} hours` : ' for good'}.`); break;
    case 'end-member': await did(id, who, await signOutMember(known(found.members), id, true)); break;
    case 'end-admin': await did(id, who, await signOutAdmin(known(found.administrators))); break;
    default: throw new Error('We don’t know that button. Reload the page.');
  }
  return true;
}
