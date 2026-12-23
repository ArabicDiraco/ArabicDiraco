import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import type { UserProfile } from '@arabicdiraco/sdk';
import { createAppCode, redeemAppCode, requireAppUser } from '$lib/server/appLogin';
import { deleteAccount, MEMBER_TABLES } from '$lib/server/deleteAccount';
import { toggleFavorite } from '$lib/server/homenetStore';
import { addToWatchlist, getWatchlist } from '$lib/server/markets/watchlist';
import { ensureProfile, getProfileByUserId } from '$lib/server/siteProfile';
import { listSavedItems, setSaved } from '$lib/server/socialStore';
import { getTurso } from '$lib/server/turso';

const member = (id: string) => ({ id, email: `${id}@x.y`, username: id, displayName: id, role: 'User' }) as unknown as UserProfile;
const verifier = 'v'.repeat(43);
const logIn = (id: string) => {
  const code = createAppCode(member(id), createHash('sha256').update(verifier).digest('base64url'));
  return new Request('http://x', { headers: { authorization: `Bearer ${redeemAppCode(code, verifier)!.token}` } });
};
const dir = mkdtempSync(join(tmpdir(), 'delete-account-'));

describe('deleting an account', () => {
  beforeAll(() => {
    vi.stubEnv('SESSION_SECRET', 'x'.repeat(40));
    vi.stubEnv('TURSO_DATABASE_URL', `file:${join(dir, 'site.db')}`);
    vi.stubEnv('TURSO_AUTH_TOKEN', 'x');
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('deletes everything of that person, nothing of others, and ends the old login', async () => {
    const [sami, noor] = [logIn('sami'), logIn('noor')];
    for (const id of ['sami', 'noor']) {
      await ensureProfile(member(id));
      await addToWatchlist(id, 'stock', 'AAPL', 'Apple');
      await setSaved('Article', 'a1', id, true, { title: 'T', slug: 's', author: 'A' });
      await toggleFavorite(id, 'home-1');
    }
    const db = getTurso();
    await db.batch(
      [
        "INSERT INTO chat_conversations VALUES ('c1', 'noor|sami', '2026', NULL), ('c2', 'noor|omar', '2026', NULL)",
        "INSERT INTO chat_members VALUES ('c1', 'sami', NULL), ('c1', 'noor', NULL), ('c2', 'noor', NULL), ('c2', 'omar', NULL)",
        "INSERT INTO chat_messages VALUES ('m1', 'c1', 'sami', 'hi', '2026'), ('m2', 'c1', 'noor', 'hi', '2026'), ('m3', 'c2', 'omar', 'hi', '2026')"
      ],
      'write'
    );

    await deleteAccount((await requireAppUser(sami)).id);

    await expect(requireAppUser(sami)).rejects.toMatchObject({ status: 401 });
    expect(await getProfileByUserId('sami')).toBeNull();
    const tables = (await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((r) => String(r.name));
    for (const table of tables) {
      const columns = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => String(r.name));
      if (!columns.includes('user_id')) continue;
      const left = await db.execute({ sql: `SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`, args: ['sami'] });
      expect(Number(left.rows[0].n), table).toBe(0);
      expect([...MEMBER_TABLES, 'site_shares', 'homenet_favorites', 'homenet_saved_searches'], 'a new table with member data').toContain(table);
    }
    expect((await db.execute('SELECT id FROM chat_messages')).rows.map((r) => r.id)).toEqual(['m3']);

    expect((await requireAppUser(noor)).id).toBe('noor');
    expect(await getWatchlist('noor')).toHaveLength(1);
    expect((await listSavedItems('noor', 'Article', 1, 10)).items).toHaveLength(1);
  });

  it('lets the person start again with a new login', async () => {
    await new Promise((r) => setTimeout(r, 5));
    expect((await requireAppUser(logIn('sami'))).id).toBe('sami');
    expect(await getWatchlist('sami')).toHaveLength(0);
  });
});
