import { randomUUID } from 'node:crypto';
import ar from '$lib/i18n/ar.json';
import { siteUrl } from './authenticSession';
import { mailOn, sendMail } from './mail';
import { ownedBy, type Member } from './ownEmail';
import { getDb, OWNED, type ApiSim } from './telebeyStore';

/** Texts are English patterns. The website, the app and emails translate them, so {line} and the like stay separate. */
const KINDS = {
  usage50: { title: 'Half of your data is used', text: '{line} has {left} GB left.', alert: true, page: '/manage-data' },
  usage75: { title: 'Most of your data is used', text: '{line} has {left} GB left.', alert: true, page: '/manage-data' },
  usage90: { title: 'Your data is almost used up', text: '{line} has {left} GB left. Top up or renew to stay online.', alert: true, page: '/manage-data' },
  usage100: { title: 'Your data is used up', text: '{line} has no data left. Top up or renew to get back online.', alert: true, page: '/manage-data' },
  expiring: { title: 'Your plan ends soon', text: '{line} runs until {date}. Renew it to stay online.', alert: true, page: '/manage-data' },
  ended: { title: 'Your plan has ended', text: '{line} ended on {date}. Renew it to get back online.', alert: true, page: '/manage-data' },
  activated: { title: 'Your line is on', text: '{line} is switched on and ready to use.', alert: false, page: '/manage-data' },
  paid: { title: 'Your payment is in', text: 'Order {order} is paid.', alert: false, page: '/order-history' },
  refund: { title: 'You’re getting money back', text: '{amount} from order {order} is on its way to you.', alert: false, page: '/billing' },
  homeReady: { title: 'HomeNet can come to you', text: 'There’s a place for your address. We keep it for you until {date}.', alert: false, page: '/homenet' },
  homeNo: { title: 'HomeNet can’t come to your address', text: 'We looked at it, and it doesn’t work there now. If that changes, you hear it from us.', alert: false, page: '/homenet' },
  homeOver: { title: 'Your place for HomeNet has ended', text: 'You didn’t order in time, so somebody else can have it. Still want HomeNet? Check your address again.', alert: false, page: '/homenet' },
  companyOpen: { title: 'Your company account is open', text: 'You can order lines for {company} now.', alert: false, page: '/company' },
  companyNo: { title: 'Your company account is closed', text: 'You can’t order for {company} right now. Think this isn’t right? Send us a message.', alert: false, page: '/company' },
  companyManager: { title: 'You can look after a company', text: 'You were added to {company}. You can order and manage its lines.', alert: false, page: '/company' },
  companyLine: { title: 'You’ve got a line', text: '{company} pays a Telebey line for you. Switch it on once you have the SIM.', alert: false, page: '/activate' },
  companyAsk: { title: 'Somebody needs more data', text: '{name} asks for more data on {line}.', alert: false, page: '/company' },
  signin: { title: 'New sign-in', text: 'Somebody signed in to your account with {device}. Not you? Go to Settings and sign out everywhere.', alert: false, page: '/profile' },
  stopped: { title: 'We signed out a device', text: 'Your sign-in with {device} turned up somewhere else, so we ended it. Sign in again.', alert: false, page: '/profile' },
  safety: { title: 'We signed you out everywhere', text: 'Something was wrong with your sign-in, so to be safe we signed out all your devices. Sign in again to go on. If it happens again, message support.', alert: false, page: '/profile' }
} as const;
export type NoticeKind = keyof typeof KINDS;

export interface Notice {
  id: string;
  kind: NoticeKind | 'message';
  title: string;
  text: string;
  values: Record<string, string>;
  simId: string | null;
  createdAt: string;
  read: boolean;
}
export interface Owner { userId: string | null; userEmail: string }

export const lineLabel = (s: ApiSim) => s.nickname || (s.msisdn ? `+${s.msisdn}` : `SIM ${s.iccid.slice(-4)}`);
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

async function insert(owner: Owner, n: { kind: string; title: string; text: string; values: Record<string, string>; simId?: string | null; once: string }) {
  const db = await getDb();
  const id = randomUUID();
  const res = await db.execute({
    sql: `INSERT OR IGNORE INTO telebey_notices (id, user_id, user_email, kind, title, text, values_json, sim_id, once, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, owner.userId, owner.userEmail, n.kind, n.title, n.text, JSON.stringify(n.values), n.simId ?? null, n.once, new Date().toISOString()]
  });
  return res.rowsAffected > 0 ? id : null;
}

/** Tells a customer once: a second call with the same `once` does nothing. Email follows on its own and never holds anything up. */
export async function notify(owner: Owner, kind: NoticeKind, values: Record<string, string>, once: string, simId?: string): Promise<void> {
  if (!owner.userId && !owner.userEmail) return;
  const k = KINDS[kind];
  const id = await insert(owner, { kind, title: k.title, text: k.text, values, simId, once });
  if (id) void email(id, owner, k.title, k.text, values, k.alert, k.page);
}

/** Written by a person in Admin. */
export async function sendMessage(owners: Owner[], title: string, text: string): Promise<void> {
  const saved: [string, Owner][] = [];
  for (const owner of owners) {
    const id = await insert(owner, { kind: 'message', title, text, values: {}, once: `message:${randomUUID()}` });
    if (id) saved.push([id, owner]);
  }
  void (async () => {
    for (const [id, owner] of saved) await email(id, owner, title, text, {}, false, '/notifications');
  })();
}

/** The last ones sent, for Admin. */
export async function sentNotices(userEmail = '', limit = 100) {
  const db = await getDb();
  const res = await db.execute({
    sql: "SELECT * FROM telebey_notices WHERE (? = '' OR lower(user_email) = lower(?)) ORDER BY created_at DESC LIMIT ?",
    args: [userEmail, userEmail, limit]
  });
  return res.rows.map((r) => ({
    id: String(r.id), userEmail: String(r.user_email), title: String(r.title), email: String(r.email),
    text: fill(String(r.text), JSON.parse(String(r.values_json)) as Record<string, string>), createdAt: String(r.created_at), read: !!r.read_at
  }));
}

async function email(id: string, owner: Owner, title: string, text: string, values: Record<string, string>, alert: boolean, page: string) {
  if (!mailOn() || !/^\S+@\S+\.\S+$/.test(owner.userEmail)) return;
  try {
    const db = await getDb();
    const p = (await db.execute({
      sql: 'SELECT language, billing_alerts FROM telebey_user_profiles WHERE user_id = ?1 OR (?1 IS NULL AND lower(email) = lower(?2)) LIMIT 1',
      args: [owner.userId, owner.userEmail]
    })).rows[0];
    // “Tell me about bills and data use” in their settings.
    if (alert && p && Number(p.billing_alerts) === 0) return;
    const lang = p?.language === 'ar' ? 'ar' : 'en';
    const say = (s: string) => (lang === 'ar' ? ((ar as Record<string, string>)[s] ?? s) : s);
    const shown = { ...values };
    if (shown.date) shown.date = new Date(shown.date).toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    let state = 'sent';
    try {
      await sendMail(owner.userEmail, fill(say(title), shown), `${fill(say(text), shown)}\n\n${siteUrl()}/${lang}${page}\n\nTelebey`);
    } catch (err) {
      state = 'failed';
      console.error('[mail]', err instanceof Error ? err.message : err);
    }
    await db.execute({ sql: 'UPDATE telebey_notices SET email = ? WHERE id = ?', args: [state, id] });
  } catch (err) {
    console.error('[mail]', err);
  }
}

const args = (user: Member) => { const { userId, userEmail } = ownedBy(user); return [userId, userEmail, userEmail]; };

export async function listNotices(user: Member): Promise<Notice[]> {
  const db = await getDb();
  const res = await db.execute({ sql: `SELECT * FROM telebey_notices WHERE ${OWNED()} ORDER BY created_at DESC LIMIT 100`, args: args(user) });
  return res.rows.map((r) => ({
    id: String(r.id), kind: String(r.kind) as Notice['kind'], title: String(r.title), text: String(r.text),
    values: JSON.parse(String(r.values_json)) as Record<string, string>, simId: r.sim_id ? String(r.sim_id) : null,
    createdAt: String(r.created_at), read: !!r.read_at
  }));
}

export async function unreadNotices(user: Member): Promise<number> {
  const db = await getDb();
  return Number((await db.execute({ sql: `SELECT COUNT(*) AS c FROM telebey_notices WHERE read_at IS NULL AND ${OWNED()}`, args: args(user) })).rows[0].c);
}

export async function readNotices(user: Member): Promise<void> {
  const db = await getDb();
  await db.execute({ sql: `UPDATE telebey_notices SET read_at = ? WHERE read_at IS NULL AND ${OWNED()}`, args: [new Date().toISOString(), ...args(user)] });
}
