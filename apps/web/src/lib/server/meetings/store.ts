import { ensureSiteSchema, getTurso, isTursoConfigured } from '../turso';
import { cached } from '$lib/server/markets/cache';
import type { Meeting } from '$lib/meetings/types';
import { fetchCalendarEvents, fetchEventPage, lumaApiKey, LumaError, type MeetingInput } from './luma';

/** Meetings in the site database, filled from Luma. */

const SYNC_EVERY = 15 * 60_000;

export function meetingsAvailable(): boolean {
  return isTursoConfigured();
}

async function db() {
  if (!isTursoConfigured()) throw new LumaError('Meetings are not available right now.', 503);
  await ensureSiteSchema();
  return getTurso();
}

function toMeeting(r: Record<string, unknown>): Meeting {
  const s = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    slug: String(r.slug),
    lumaEventId: s(r.luma_event_id),
    url: String(r.url),
    name: String(r.name),
    description: String(r.description ?? ''),
    startAt: String(r.start_at),
    endAt: s(r.end_at),
    timezone: s(r.timezone),
    coverUrl: s(r.cover_url),
    online: Number(r.online) === 1,
    venue: s(r.venue),
    city: s(r.city),
    country: s(r.country),
    organizer: s(r.organizer),
    priceLabel: s(r.price_label),
    source: r.source === 'api' ? 'api' : 'link',
    hidden: Number(r.hidden) === 1,
    updatedAt: String(r.updated_at)
  };
}

const COLS =
  'slug, luma_event_id, url, name, description, start_at, end_at, timezone, cover_url, online, venue, city, country, organizer, price_label, source, hidden, updated_at';

export async function listMeetings(opts: { includeHidden?: boolean } = {}): Promise<Meeting[]> {
  if (!isTursoConfigured()) return [];
  const client = await db();
  const res = await client.execute(
    `SELECT ${COLS} FROM site_meetings ${opts.includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY start_at ASC LIMIT 500`
  );
  return res.rows.map((r) => toMeeting(r as unknown as Record<string, unknown>));
}

export async function getMeeting(slug: string): Promise<Meeting | null> {
  if (!isTursoConfigured()) return null;
  const client = await db();
  const res = await client.execute({ sql: `SELECT ${COLS} FROM site_meetings WHERE slug = ? LIMIT 1`, args: [slug] });
  return res.rows[0] ? toMeeting(res.rows[0] as unknown as Record<string, unknown>) : null;
}

/** Insert or refresh a meeting. Keeps whether it was hidden and who added it. */
export async function saveMeeting(m: MeetingInput, addedBy: string | null = null): Promise<void> {
  const client = await db();
  const now = new Date().toISOString();
  await client.execute({
    sql: `INSERT INTO site_meetings (slug, luma_event_id, url, name, description, start_at, end_at, timezone, cover_url,
            online, venue, city, country, organizer, price_label, source, hidden, added_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
          ON CONFLICT (slug) DO UPDATE SET
            luma_event_id = COALESCE(excluded.luma_event_id, site_meetings.luma_event_id),
            url = excluded.url, name = excluded.name, description = excluded.description,
            start_at = excluded.start_at, end_at = excluded.end_at, timezone = excluded.timezone,
            cover_url = excluded.cover_url, online = excluded.online, venue = excluded.venue,
            city = excluded.city, country = excluded.country,
            organizer = COALESCE(excluded.organizer, site_meetings.organizer),
            price_label = COALESCE(excluded.price_label, site_meetings.price_label),
            source = CASE WHEN site_meetings.source = 'link' THEN 'link' ELSE excluded.source END,
            updated_at = excluded.updated_at`,
    args: [
      m.slug, m.lumaEventId, m.url, m.name, m.description, m.startAt, m.endAt, m.timezone, m.coverUrl,
      m.online ? 1 : 0, m.venue, m.city, m.country, m.organizer, m.priceLabel, m.source, addedBy, now, now
    ]
  });
}

export async function setHidden(slug: string, hidden: boolean): Promise<void> {
  const client = await db();
  await client.execute({ sql: 'UPDATE site_meetings SET hidden = ?, updated_at = ? WHERE slug = ?', args: [hidden ? 1 : 0, new Date().toISOString(), slug] });
}

export async function deleteMeeting(slug: string): Promise<void> {
  const client = await db();
  await client.execute({ sql: 'DELETE FROM site_meetings WHERE slug = ?', args: [slug] });
}

/** Add a public Luma event by its link (or refresh it from its page). */
export async function importFromLuma(slug: string, addedBy: string | null): Promise<MeetingInput> {
  const event = await fetchEventPage(slug);
  await saveMeeting(event, addedBy);
  return event;
}

/** Copy the calendar's public events from the Luma API into the database. */
export async function syncCalendar(): Promise<number> {
  const key = lumaApiKey();
  if (!key || !isTursoConfigured()) return 0;
  const events = await fetchCalendarEvents(key);
  for (const e of events) await saveMeeting(e);
  return events.length;
}

/** Sync at most every 15 minutes; a failing sync never breaks the page. */
export async function syncCalendarIfDue(): Promise<void> {
  if (!lumaApiKey() || !isTursoConfigured()) return;
  await cached('luma:calendar-sync', SYNC_EVERY, syncCalendar).catch(() => 0);
}
