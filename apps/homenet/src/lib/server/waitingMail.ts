import { createTransport } from 'nodemailer';
import { env } from '$env/dynamic/private';
import { dbClient, listWaiting, type WaitingKind } from './homenetStore';

/**
 * An email to HomeNet itself when something new waits in Admin. It says how much waits, and never who wrote what: that
 * stays in Admin, so the company behind the mailbox does not get it.
 */
const EVERY = 2 * 60_000;
const AFTER_A_PROBLEM = 30 * 60_000;

const KINDS: Record<WaitingKind, { one: string; more: string; page: string }> = {
  request: { one: 'new request or question', more: 'new requests or questions', page: '/homenet/leads' },
  report: { one: 'new report', more: 'new reports', page: '/homenet/leads' },
  home: { one: 'home to approve', more: 'homes to approve', page: '/homenet' },
  advisor: { one: 'advisor to check', more: 'advisors to check', page: '/homenet/agents' }
};

const setting = (name: string) => (env[name] ?? '').trim();

const mailPort = () => Number(setting('MAIL_PORT')) || 587;

const mailIsOn = () => ['MAIL_HOST', 'MAIL_USER', 'MAIL_PASSWORD'].every(setting);

/** The address that gets the emails; empty while they are off. */
export const mailTo = () => (mailIsOn() ? setting('MAIL_TO') || setting('MAIL_USER') : '');

async function send(subject: string, text: string): Promise<void> {
  const port = mailPort();
  await createTransport({
    host: setting('MAIL_HOST'),
    port,
    // Port 465 is encrypted from the start. On the others the password is only sent after the connection is.
    secure: port === 465,
    requireTLS: true,
    auth: { user: setting('MAIL_USER'), pass: env.MAIL_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000
  }).sendMail({
    from: { name: 'HomeNet', address: setting('MAIL_FROM') || setting('MAIL_USER') },
    to: mailTo(),
    subject,
    text
  });
}

export const sendTestMail = () =>
  send('HomeNet: a test', 'It works. From now on you get an email here when something waits for you in HomeNet Admin.');

/** Why an email could not be sent, in words that help to repair it. */
export function mailProblem(err: unknown): string {
  const { code, message } = err as { code?: string; message: string };
  if (code === 'EAUTH') return 'The mail server refuses MAIL_USER with this MAIL_PASSWORD.';
  if (code === 'EDNS') return `There is no mail server called ${setting('MAIL_HOST')}. Check MAIL_HOST.`;
  if (code === 'ETIMEDOUT' || /ETIMEDOUT|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH/.test(message)) {
    return `The mail server ${setting('MAIL_HOST')} does not answer. Many hosting companies close the ports for email: ask them to open port ${mailPort()}.`;
  }
  return `The mail server says: ${message}`;
}

/** One email when something waits that was not told before. What was told is kept, so nothing gets lost in an update. */
async function tellWhatIsNew(): Promise<void> {
  const waiting = await listWaiting();
  const before = (await dbClient().execute("SELECT value FROM homenet_settings WHERE key = 'told'")).rows[0];
  const told = new Set<string>(before ? JSON.parse(String(before.value)) : []);
  const news = waiting.some((w) => !told.has(w.id));
  if (!news && waiting.length === told.size) return;
  if (news) {
    const admin = (setting('ADMIN_URL') || 'http://localhost:3001').replace(/\/+$/, '');
    const lines = Object.entries(KINDS).flatMap(([kind, { one, more, page }]) => {
      const n = waiting.filter((w) => w.kind === kind).length;
      return n ? [{ what: `${n} ${n === 1 ? one : more}`, page: admin + page }] : [];
    });
    await send(
      `HomeNet: ${lines.map((l) => l.what).join(', ')}`,
      [
        'This waits for you in HomeNet Admin:',
        '',
        ...lines.map((l) => `- ${l.what}\n  ${l.page}`),
        '',
        'Answer a report within 24 hours. Names and messages are only in Admin, not in this email.'
      ].join('\n')
    );
  }
  await dbClient().execute({
    sql: `INSERT INTO homenet_settings (key, value, updated_at) VALUES ('told', ?, ?)
          ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [JSON.stringify(waiting.map((w) => w.id)), new Date().toISOString()]
  });
}

/** Started once with the server, see `init` in hooks.server.ts. */
export function watchWaiting(): void {
  if (!mailIsOn()) return;
  let quietUntil = 0;
  setInterval(() => {
    if (Date.now() < quietUntil) return;
    // Also keeps the next round away while this one is still busy.
    quietUntil = Date.now() + AFTER_A_PROBLEM;
    tellWhatIsNew().then(
      () => (quietUntil = 0),
      (err) => console.error('HomeNet could not tell by email what waits in Admin', err)
    );
  }, EVERY).unref();
}
