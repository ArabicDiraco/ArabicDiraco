import ar from '$lib/i18n/ar.json';
import type { Lang } from '$lib/i18n/paths';
import { regionName } from '$lib/region';
import { siteUrl } from './authenticSession';
import { mailOn, sendMail } from './mail';
import { getDb, logAudit } from './telebeyStore';

/** People who want to hear when Telebey opens in their country. They get one email, and then their address is deleted. */
export async function joinWaitlist(email: string, country: string, language: Lang): Promise<void> {
  await (await getDb()).execute({
    sql: 'INSERT OR IGNORE INTO telebey_waitlist (email, country, language, created_at) VALUES (?, ?, ?, ?)',
    args: [email, country, language, new Date().toISOString()]
  });
}

export async function waitingPerCountry(): Promise<{ country: string; people: number; busy: boolean }[]> {
  const res = await (await getDb()).execute('SELECT country, COUNT(*) AS c FROM telebey_waitlist GROUP BY country ORDER BY c DESC, country');
  return res.rows.map((r) => ({ country: String(r.country), people: Number(r.c), busy: busy.has(String(r.country)) }));
}

const busy = new Set<string>();

/** Writes to everyone waiting for a country and takes each off the list. Runs on by itself, because a long list takes a while. */
export async function tellWaiting(country: string, actor: string): Promise<number> {
  if (!mailOn()) throw new Error('Email isn’t set up yet, so nobody would hear it.');
  if (busy.has(country)) throw new Error('These emails are already being sent.');
  const db = await getDb();
  const people = (await db.execute({ sql: 'SELECT email, language FROM telebey_waitlist WHERE country = ?', args: [country] })).rows;
  if (!people.length) return 0;
  busy.add(country);
  void (async () => {
    let sent = 0;
    for (const p of people) {
      const lang: Lang = p.language === 'ar' ? 'ar' : 'en';
      const say = (s: string) => (lang === 'ar' ? ((ar as Record<string, string>)[s] ?? s) : s).replace('{country}', regionName(country, lang));
      try {
        await sendMail(
          String(p.email),
          say('Telebey is open in {country}'),
          `${say('You asked us to write when Telebey opened in {country}. You can order now.')}\n\n${siteUrl()}/${lang}/plans\n\n${say('This was the only email. We’ve deleted your address.')}\n\nTelebey`
        );
        await db.execute({ sql: 'DELETE FROM telebey_waitlist WHERE email = ? AND country = ?', args: [p.email, country] });
        sent++;
      } catch (err) {
        console.error('[waitlist]', err instanceof Error ? err.message : err);
      }
    }
    busy.delete(country);
    await logAudit(actor, 'TELL_WAITLIST', country, `${sent} of ${people.length} emails sent`);
  })();
  return people.length;
}
