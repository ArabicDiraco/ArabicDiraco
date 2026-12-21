import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { ensureSiteSchema, getTurso, isTursoConfigured } from '../turso';
import { COIN_ID, STOCK_SYMBOL, type AssetKind, type WatchItem } from '$lib/markets/types';
import { MarketError } from './cache';

/** A member's followed stocks and coins, kept in Turso or local SQLite (.data/social.db). */

const MAX_ITEMS = 100;

let localClient: Client | null = null;
let localSchemaReady: Promise<void> | null = null;

export function watchlistAvailable(): boolean {
  return true;
}

export function validAsset(kind: unknown, symbol: unknown): { kind: AssetKind; symbol: string } | null {
  if (kind === 'stock' && typeof symbol === 'string' && STOCK_SYMBOL.test(symbol)) return { kind, symbol };
  if (kind === 'crypto' && typeof symbol === 'string' && COIN_ID.test(symbol)) return { kind, symbol };
  return null;
}

function getLocalClient(): Client {
  if (localClient) return localClient;
  const dbPath = resolve(process.cwd(), '.data', 'social.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  localClient = createClient({ url: `file:${dbPath}` });
  return localClient;
}

async function ensureLocalWatchlistSchema(): Promise<void> {
  if (!localSchemaReady) {
    localSchemaReady = (async () => {
      const client = getLocalClient();
      await client.execute(`
        CREATE TABLE IF NOT EXISTS site_watchlist (
          user_id TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('stock', 'crypto')),
          symbol TEXT NOT NULL,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, kind, symbol)
        )
      `);
    })().catch((err) => {
      localSchemaReady = null;
      throw err;
    });
  }
  await localSchemaReady;
}

async function db(): Promise<Client> {
  if (isTursoConfigured()) {
    await ensureSiteSchema();
    return getTurso();
  }
  await ensureLocalWatchlistSchema();
  return getLocalClient();
}

export async function getWatchlist(userId: string): Promise<WatchItem[]> {
  const client = await db();
  const res = await client.execute({
    sql: 'SELECT kind, symbol, name, created_at FROM site_watchlist WHERE user_id = ? ORDER BY created_at DESC',
    args: [userId]
  });
  return res.rows.map((r) => {
    const row = r as unknown as Record<string, unknown>;
    return { kind: row.kind as AssetKind, symbol: String(row.symbol), name: String(row.name), addedAt: String(row.created_at) };
  });
}

export async function isWatched(userId: string, kind: AssetKind, symbol: string): Promise<boolean> {
  const client = await db();
  const res = await client.execute({
    sql: 'SELECT 1 FROM site_watchlist WHERE user_id = ? AND kind = ? AND symbol = ? LIMIT 1',
    args: [userId, kind, symbol]
  });
  return !!res.rows[0];
}

export async function addToWatchlist(userId: string, kind: AssetKind, symbol: string, name: string): Promise<void> {
  const client = await db();
  const count = await client.execute({ sql: 'SELECT COUNT(*) AS n FROM site_watchlist WHERE user_id = ?', args: [userId] });
  if (Number((count.rows[0] as unknown as Record<string, unknown>)?.n ?? 0) >= MAX_ITEMS) {
    throw new MarketError(`You can follow up to ${MAX_ITEMS} items.`, 400);
  }
  await client.execute({
    sql: `INSERT INTO site_watchlist (user_id, kind, symbol, name, created_at) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (user_id, kind, symbol) DO NOTHING`,
    args: [userId, kind, symbol, name.slice(0, 120), new Date().toISOString()]
  });
}

export async function removeFromWatchlist(userId: string, kind: AssetKind, symbol: string): Promise<void> {
  const client = await db();
  await client.execute({
    sql: 'DELETE FROM site_watchlist WHERE user_id = ? AND kind = ? AND symbol = ?',
    args: [userId, kind, symbol]
  });
}
