import ar from '$lib/i18n/ar.json';
import { mailOn, sendMail } from './mail';
import type { Person } from './cloudAccess';
import { cloudDoors } from './cloudSettings';
import { tooManyBy } from './limit';
import { plain } from './plain';

/**
 * The only emails Cloud sends: somebody shared something with you. The link is made here and always goes to our own site.
 * What the sender types never turns into a link, and the mail says whose address it came from.
 */

const ONE = '{email} shared “{name}” with you on Telebey Cloud.';
const SUBJECT = '{email} shared something with you';
const OPEN = 'Open it here:';
const PASSWORD = 'It has a password. Ask {email} for it.';
const NOTE = 'They wrote: “{note}”';
const UNKNOWN = 'Don’t know this person? Then don’t open it.';

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
const inArabic = (text: string) => (ar as Record<string, string>)[text] ?? '';

/** False when nothing was sent. We don't know which language they read, so it says everything in both. */
export async function mailShare(from: Person, to: string, what: { name: string; url: string; note?: string; hasPassword?: boolean }): Promise<boolean> {
  if (!mailOn() || !(await cloudDoors()).mail) return false;
  if (tooManyBy(from.id, 'cloud mail', 20, 24) || tooManyBy(to, 'cloud mail to', 5, 24)) return false;
  const note = plain(what.note ?? '', 200);
  const values = { email: from.email, name: plain(what.name.replace(/\.[a-z0-9]{1,12}$/i, ''), 80) || 'Telebey Cloud', note };
  const body = (say: (text: string) => string) =>
    [say(ONE), note && say(NOTE), what.hasPassword && say(PASSWORD), `${say(OPEN)}\n${what.url}`, say(UNKNOWN)]
      .filter((part): part is string => !!part)
      .map((part) => fill(part, values))
      .join('\n\n');
  try {
    await sendMail(to, fill(SUBJECT, values), `${body((text) => text)}\n\n\n${inArabic(ONE) ? `${body(inArabic)}\n\n` : ''}Telebey`);
    return true;
  } catch (err) {
    console.error('[mail]', err instanceof Error ? err.message : err);
    return false;
  }
}
