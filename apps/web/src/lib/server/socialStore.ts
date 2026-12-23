import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { isTursoConfigured, getTurso } from './turso';

/**
 * Real persistent storage for content likes, saves (bookmarks), and shares.
 * Uses Turso when TURSO_DATABASE_URL is configured; otherwise persists to a real local
 * SQLite database at `.data/social.db` (via @libsql/client) so counts start at 0 and
 * persist across reloads and restarts with zero fake/mocked numbers.
 */

const VALID_TYPES = new Set(['Article', 'Podcast', 'PodcastEpisode', 'Audio', 'AudioTrack', 'Book', 'RadioStation']);

let localClient: Client | null = null;
let schemaReady: Promise<void> | null = null;

export function socialDb(): Client {
  if (isTursoConfigured()) return getTurso();
  if (localClient) return localClient;
  const dbPath = resolve(process.cwd(), '.data', 'social.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  localClient = createClient({ url: `file:${dbPath}` });
  return localClient;
}

async function ensureSocialSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = socialDb();
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS site_likes (
          content_type TEXT NOT NULL,
          content_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (content_type, content_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS idx_site_likes_content ON site_likes (content_type, content_id);

        CREATE TABLE IF NOT EXISTS site_saves (
          id TEXT NOT NULL UNIQUE,
          content_type TEXT NOT NULL,
          content_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          slug TEXT NOT NULL DEFAULT '',
          author TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          PRIMARY KEY (content_type, content_id, user_id)
        );
        CREATE INDEX IF NOT EXISTS idx_site_saves_user ON site_saves (user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS site_shares (
          id TEXT PRIMARY KEY,
          content_type TEXT NOT NULL,
          content_id TEXT NOT NULL,
          user_id TEXT,
          channel TEXT NOT NULL DEFAULT 'link',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_site_shares_content ON site_shares (content_type, content_id);
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

export function normalizeContentType(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return VALID_TYPES.has(t) ? t : null;
}

export function normalizeContentId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim();
  if (!id || id.length > 200) return null;
  return id;
}

export interface ContentSocialState {
  likeCount: number;
  isLiked: boolean;
  isSaved: boolean;
  shareCount: number;
}

export async function getContentSocial(
  contentType: string,
  contentId: string,
  userId?: string | null
): Promise<ContentSocialState> {
  await ensureSocialSchema();
  const db = socialDb();

  const [likesRes, sharesRes, likedRes, savedRes] = await Promise.all([
    db.execute({
      sql: 'SELECT COUNT(*) AS n FROM site_likes WHERE content_type = ? AND content_id = ?',
      args: [contentType, contentId]
    }),
    db.execute({
      sql: 'SELECT COUNT(*) AS n FROM site_shares WHERE content_type = ? AND content_id = ?',
      args: [contentType, contentId]
    }),
    userId
      ? db.execute({
          sql: 'SELECT 1 FROM site_likes WHERE content_type = ? AND content_id = ? AND user_id = ? LIMIT 1',
          args: [contentType, contentId, userId]
        })
      : Promise.resolve({ rows: [] }),
    userId
      ? db.execute({
          sql: 'SELECT 1 FROM site_saves WHERE content_type = ? AND content_id = ? AND user_id = ? LIMIT 1',
          args: [contentType, contentId, userId]
        })
      : Promise.resolve({ rows: [] })
  ]);

  const likeCount = Number((likesRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
  const shareCount = Number((sharesRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);

  return {
    likeCount,
    isLiked: likedRes.rows.length > 0,
    isSaved: savedRes.rows.length > 0,
    shareCount
  };
}

export async function toggleLike(
  contentType: string,
  contentId: string,
  userId: string
): Promise<{ isLiked: boolean; likeCount: number }> {
  await ensureSocialSchema();
  const db = socialDb();

  const existing = await db.execute({
    sql: 'SELECT 1 FROM site_likes WHERE content_type = ? AND content_id = ? AND user_id = ? LIMIT 1',
    args: [contentType, contentId, userId]
  });

  let isLiked: boolean;
  if (existing.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM site_likes WHERE content_type = ? AND content_id = ? AND user_id = ?',
      args: [contentType, contentId, userId]
    });
    isLiked = false;
  } else {
    await db.execute({
      sql: `INSERT OR IGNORE INTO site_likes (content_type, content_id, user_id, created_at)
            VALUES (?, ?, ?, ?)`,
      args: [contentType, contentId, userId, new Date().toISOString()]
    });
    isLiked = true;
  }

  const countRes = await db.execute({
    sql: 'SELECT COUNT(*) AS n FROM site_likes WHERE content_type = ? AND content_id = ?',
    args: [contentType, contentId]
  });
  const likeCount = Number((countRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
  return { isLiked, likeCount };
}

export interface SaveMetadata {
  title?: string;
  slug?: string;
  author?: string;
}

/** Saves or removes, whatever the state was. */
export async function setSaved(contentType: string, contentId: string, userId: string, saved: boolean, meta?: SaveMetadata): Promise<void> {
  await ensureSocialSchema();
  const db = socialDb();
  if (!saved) {
    await db.execute({
      sql: 'DELETE FROM site_saves WHERE content_type = ? AND content_id = ? AND user_id = ?',
      args: [contentType, contentId, userId]
    });
    return;
  }
  await db.execute({
    sql: `INSERT OR REPLACE INTO site_saves (id, content_type, content_id, user_id, title, slug, author, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      crypto.randomUUID(),
      contentType,
      contentId,
      userId,
      (meta?.title ?? '').slice(0, 240),
      (meta?.slug ?? '').slice(0, 240),
      (meta?.author ?? '').slice(0, 120),
      new Date().toISOString()
    ]
  });
}

export async function toggleSave(
  contentType: string,
  contentId: string,
  userId: string,
  meta?: SaveMetadata
): Promise<{ isSaved: boolean }> {
  await ensureSocialSchema();
  const db = socialDb();

  const existing = await db.execute({
    sql: 'SELECT 1 FROM site_saves WHERE content_type = ? AND content_id = ? AND user_id = ? LIMIT 1',
    args: [contentType, contentId, userId]
  });

  if (existing.rows.length > 0) {
    await db.execute({
      sql: 'DELETE FROM site_saves WHERE content_type = ? AND content_id = ? AND user_id = ?',
      args: [contentType, contentId, userId]
    });
    return { isSaved: false };
  }

  await setSaved(contentType, contentId, userId, true, meta);
  return { isSaved: true };
}

export async function recordShare(
  contentType: string,
  contentId: string,
  userId?: string | null,
  channel = 'link'
): Promise<{ shareCount: number }> {
  await ensureSocialSchema();
  const db = socialDb();

  await db.execute({
    sql: `INSERT INTO site_shares (id, content_type, content_id, user_id, channel, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      crypto.randomUUID(),
      contentType,
      contentId,
      userId ?? null,
      channel.slice(0, 32),
      new Date().toISOString()
    ]
  });

  const countRes = await db.execute({
    sql: 'SELECT COUNT(*) AS n FROM site_shares WHERE content_type = ? AND content_id = ?',
    args: [contentType, contentId]
  });
  const shareCount = Number((countRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0);
  return { shareCount };
}

export interface SiteSavedItem {
  id: string;
  contentId: string;
  contentType: string;
  title: string;
  slug: string;
  author: string;
  savedAtUtc: string;
}

export async function listSavedItems(
  userId: string,
  contentType?: string,
  page = 1,
  pageSize = 24
): Promise<{ items: SiteSavedItem[]; totalCount: number }> {
  await ensureSocialSchema();
  const db = socialDb();
  const safePage = Math.max(1, page);
  const offset = (safePage - 1) * pageSize;

  const where = contentType ? 'WHERE user_id = ? AND content_type = ?' : 'WHERE user_id = ?';
  const baseArgs = contentType ? [userId, contentType] : [userId];

  const [rowsRes, countRes] = await Promise.all([
    db.execute({
      sql: `SELECT id, content_id, content_type, title, slug, author, created_at
            FROM site_saves ${where}
            ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      args: [...baseArgs, pageSize, offset]
    }),
    db.execute({
      sql: `SELECT COUNT(*) AS n FROM site_saves ${where}`,
      args: baseArgs
    })
  ]);

  const items: SiteSavedItem[] = rowsRes.rows.map((r) => {
    const row = r as unknown as Record<string, unknown>;
    return {
      id: String(row.id),
      contentId: String(row.content_id),
      contentType: String(row.content_type),
      title: String(row.title || 'Saved item'),
      slug: String(row.slug || ''),
      author: String(row.author || ''),
      savedAtUtc: String(row.created_at)
    };
  });

  return {
    items,
    totalCount: Number((countRes.rows[0] as unknown as Record<string, unknown>)?.n ?? 0)
  };
}

export async function removeSavedByIdOrContent(userId: string, idOrContentId: string): Promise<void> {
  await ensureSocialSchema();
  const db = socialDb();
  await db.execute({
    sql: 'DELETE FROM site_saves WHERE user_id = ? AND (id = ? OR content_id = ?)',
    args: [userId, idOrContentId, idOrContentId]
  });
}
