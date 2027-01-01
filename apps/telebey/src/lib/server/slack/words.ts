import { adminOrigin } from '../adminDoor';

/** The pieces a message in Slack is made of. */

const cut = (text: string, most: number): string => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

/** For our own text with formatting: signs that mean something to Slack become ordinary ones. */
export const escaped = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What somebody typed, exactly as it is. It can't call everybody, look like a link of ours, or be bold. */
export const plain = (text: string, most = 2900) => ({ type: 'plain_text', emoji: false, text: cut(text.replace(/</g, '‹').replace(/>/g, '›').trim(), most) || '-' });

export const header = (text: string) => ({ type: 'header', text: plain(text, 140) });
export const section = (text: string) => ({ type: 'section', text: plain(text) });
export const small = (text: string) => ({ type: 'context', elements: [plain(text, 1900)] });

/** Two columns with a bold name above each value. For what we know ourselves, not for what customers typed. */
export const fields = (values: Record<string, string | number>) => ({
  type: 'section',
  fields: Object.entries(values).map(([name, value]) => ({ type: 'mrkdwn', verbatim: true, text: `*${escaped(name)}:*\n${escaped(cut(String(value), 1500))}` }))
});

/** Who the customer is stays in Admin, behind the second step, where the log says who looked. */
export function inAdmin(path: string, label: string) {
  const origin = adminOrigin();
  return origin ? [{ type: 'context', elements: [{ type: 'mrkdwn', verbatim: true, text: `<${new URL(path, origin).href}|${escaped(label)}>` }] }] : [];
}

/** Ordinary, Arabic and Persian digits. */
const NUMBER = /\+?[\d٠-٩۰-۹](?:[\s().-]{0,2}[\d٠-٩۰-۹]){7,}/g;
const DATE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[-.]\d{1,2}[-.]\d{2,4})( \d{1,2})?$/;
/**
 * Takes out what says who somebody is or opens something: email addresses, phone and card numbers, codes of eSIMs, keys. People type
 * those in a question, and an error can have them too. The end of a number stays, to know which one it is.
 */
export const masked = (text: string): string =>
  text
    .replace(/LPA:1\$\S+/gi, 'LPA:…')
    .replace(/[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+/g, '…@…')
    .replace(/(?=[\w+/=-]*\d)(?=[\w+/=-]*[a-z])[\w+/=-]{24,}/gi, '…')
    .replace(NUMBER, (n) => (DATE.test(n) ? n : `…${n.replace(/[\s().+-]/g, '').slice(-4)}`));
