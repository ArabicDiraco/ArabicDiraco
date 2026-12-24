import { randomBytes } from 'node:crypto';
import { fail, type RequestEvent } from '@sveltejs/kit';
import { lastingDb } from './localDb';
import { sharedAvailable, writeShared } from './shared';

/**
 * What people send from the website: questions on /support and requests about homes.
 *
 * On Netlify every message is one file in the project's own storage (Netlify > the project > Blobs > messages), by day,
 * where the owner reads and deletes them. Elsewhere it is a row of `site_messages` in the site's database.
 */
export interface Message {
  topic: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  /** Answers to a form's own questions, such as the budget for a home. */
  details: Record<string, string>;
}

/** No letters or digits that look alike: people read it out or type it over. */
const SIGNS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const newReference = () => [...randomBytes(7)].map((b) => SIGNS[b % SIGNS.length]).join('');

/** The number the person can refer to, or null when the message could not be kept anywhere. */
export async function keepMessage(message: Message): Promise<string | null> {
  const reference = newReference();
  const at = new Date().toISOString();
  if (sharedAvailable()) {
    const key = `${at.slice(0, 10)}/${at.slice(11, 19).replaceAll(':', '')}-${reference}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (await writeShared('messages', key, { reference, at, ...message })) return reference;
    }
  }
  try {
    const db = lastingDb('social.db', 'There is no place to keep messages.');
    await db.execute(`CREATE TABLE IF NOT EXISTS site_messages (
      reference TEXT PRIMARY KEY, topic TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
      message TEXT NOT NULL, details TEXT NOT NULL, created_at TEXT NOT NULL
    )`);
    await db.execute({
      sql: 'INSERT INTO site_messages VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      args: [reference, message.topic, message.name, message.email, message.phone, message.message, JSON.stringify(message.details), at]
    });
    return reference;
  } catch (err) {
    console.error('[inbox] A message could not be kept:', err);
    return null;
  }
}

/** Whether this server has a place for messages. */
export function inboxAvailable(): boolean {
  if (sharedAvailable()) return true;
  try {
    lastingDb('social.db', 'There is no place to keep messages.');
    return true;
  } catch {
    return false;
  }
}

const WINDOW_MS = 10 * 60_000;
const MAX_IN_WINDOW = 5;
const sentBy = new Map<string, number[]>();

function tooMany(address: string, now = Date.now()): boolean {
  if (sentBy.size > 5_000) sentBy.clear();
  const recent = (sentBy.get(address) ?? []).filter((t) => t > now - WINDOW_MS);
  if (recent.length >= MAX_IN_WINDOW) return true;
  sentBy.set(address, [...recent, now]);
  return false;
}

/** The answer of a form action that takes a message; `MessageForm.svelte` shows it. */
export interface MessageResult {
  topic: string;
  sent?: boolean;
  reference?: string;
  error?: string;
  values?: Record<string, string>;
}

/**
 * Reads, checks and keeps the message of a form made with `MessageForm.svelte`.
 * `details` are the names of the form's own fields. `keep` is for messages that go elsewhere first.
 */
export async function takeMessage(
  event: Pick<RequestEvent, 'request' | 'getClientAddress'>,
  topic: string,
  { details = [], messageRequired = true, keep = keepMessage }: { details?: string[]; messageRequired?: boolean; keep?: typeof keepMessage } = {}
) {
  const form = await event.request.formData();
  const text = (field: string, max: number) =>
    String(form.get(field) ?? '')
      .replace(/\r\n/g, '\n')
      .trim()
      .slice(0, max);
  const values = { name: text('name', 100), email: text('email', 200), phone: text('phone', 40), message: text('message', 4_000) };
  const answers = Object.fromEntries(details.map((field) => [field, text(field, 300)]).filter(([, value]) => value));
  const refuse = (status: number, error: string) =>
    fail<MessageResult>(status, { topic, error, values: { ...values, ...answers } });

  // Nobody sees this field. Programs that fill in every form do, so they get the usual answer and nothing is kept.
  if (text('website', 10)) return { topic, sent: true, reference: newReference() } satisfies MessageResult;

  if (!values.name) return refuse(400, 'Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) return refuse(400, 'Please enter your email address, so we can answer you.');
  if (messageRequired && values.message.length < 10) return refuse(400, 'Please write a little more, so we understand your question.');
  if (tooMany(event.getClientAddress())) return refuse(429, 'You sent several messages just now. Please try again in ten minutes.');

  const reference = await keep({ topic, ...values, details: answers });
  if (!reference) return refuse(503, 'Your message could not be saved, so we did not get it. Please try again in a few minutes.');
  return { topic, sent: true, reference } satisfies MessageResult;
}
