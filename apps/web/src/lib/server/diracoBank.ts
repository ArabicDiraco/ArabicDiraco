import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createClient, type Client } from '@libsql/client';
import { env } from '$env/dynamic/private';
import type { UserProfile } from '@arabicdiraco/sdk';
import { getTurso, isTursoConfigured } from './turso';

/**
 * Diraco Bank account lookup & Diraco App investment order handoff.
 *
 * - Checks whether the signed-in user has a Diraco bank account (first querying the
 *   Diraco Pay banking API when DIRACO_PAY_API_URL + DIRACO_PAY_API_KEY are configured,
 *   falling back to the persistent `site_diraco_bank_accounts` link table).
 * - Stores investment orders (including Stop-loss price) in `site_diraco_app_orders`
 *   so the Diraco app can pick them up and execute them.
 */

export interface DiracoBankAccount {
  hasAccount: boolean;
  accountId?: string;
  accountName?: string;
  iban?: string;
  currency?: string;
  balance?: number;
  source?: 'diraco_api' | 'linked';
}

export interface DiracoAppOrder {
  id: string;
  reference: string;
  userId: string;
  symbol: string;
  instrumentName: string;
  side: 'buy' | 'sell';
  orderType: 'market' | 'limit' | 'stop' | 'stop_limit';
  quantity: number | null;
  notional: number | null;
  limitPrice: number | null;
  stopLossPrice: number | null;
  estimatedPrice: number | null;
  timeInForce: 'day' | 'gtc';
  status: 'sent_to_app' | 'cancelled';
  appDeepLink: string;
  webHandoffUrl: string;
  createdAtUtc: string;
}

let localClient: Client | null = null;
let schemaReady: Promise<void> | null = null;

function readEnv(name: string): string {
  return (env[name] || process.env[name] || '').trim();
}

export function diracoPayUrl(): string {
  return (readEnv('PUBLIC_DIRACO_PAY_URL') || readEnv('DIRACO_PAY_URL') || 'http://localhost:3003').replace(/\/+$/, '');
}

function bankDb(): Client {
  if (isTursoConfigured()) return getTurso();
  if (localClient) return localClient;
  const dbPath = resolve(process.cwd(), '.data', 'social.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  localClient = createClient({ url: `file:${dbPath}` });
  return localClient;
}

async function ensureBankSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = bankDb();
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS site_diraco_bank_accounts (
          user_id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL,
          account_name TEXT NOT NULL,
          iban TEXT NOT NULL,
          currency TEXT NOT NULL DEFAULT 'EUR',
          balance REAL NOT NULL DEFAULT 0,
          linked_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS site_diraco_app_orders (
          id TEXT PRIMARY KEY,
          reference TEXT NOT NULL UNIQUE,
          user_id TEXT NOT NULL,
          symbol TEXT NOT NULL,
          instrument_name TEXT NOT NULL DEFAULT '',
          side TEXT NOT NULL,
          order_type TEXT NOT NULL,
          quantity REAL,
          notional REAL,
          limit_price REAL,
          stop_loss_price REAL,
          estimated_price REAL,
          time_in_force TEXT NOT NULL DEFAULT 'day',
          status TEXT NOT NULL DEFAULT 'sent_to_app',
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_diraco_app_orders_user ON site_diraco_app_orders (user_id, created_at DESC);
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

/** Queries the live Diraco Pay banking API if configured on this server. */
async function fetchLiveDiracoBankAccount(user: UserProfile): Promise<DiracoBankAccount | null> {
  const apiUrl = readEnv('DIRACO_PAY_API_URL');
  const apiKey = readEnv('DIRACO_PAY_API_KEY');
  if (!apiUrl || !apiKey) return null;

  try {
    const sessRes = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/v1/diraco-pay/session`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        'X-Diraco-Pay-Key': apiKey
      },
      body: JSON.stringify({
        centralUserId: user.id,
        email: user.email,
        name: user.displayName,
        access: 'read'
      }),
      signal: AbortSignal.timeout(4000)
    });
    if (!sessRes.ok) return null;
    const sess = (await sessRes.json()) as { accessToken?: string };
    if (!sess.accessToken) return null;

    const ovRes = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/v1/banking/overview`, {
      headers: { accept: 'application/json', authorization: `Bearer ${sess.accessToken}` },
      signal: AbortSignal.timeout(4000)
    });
    if (!ovRes.ok) return null;
    const ov = (await ovRes.json()) as {
      accounts?: Array<{ id?: string; name?: string; iban?: string; currency?: string; balance?: number }>;
    };
    const primary = ov.accounts?.[0];
    if (!primary) return { hasAccount: false };

    return {
      hasAccount: true,
      accountId: primary.id || 'diraco-bank',
      accountName: primary.name || 'Diraco Personal Account',
      iban: primary.iban || '',
      currency: primary.currency || 'EUR',
      balance: typeof primary.balance === 'number' ? primary.balance : undefined,
      source: 'diraco_api'
    };
  } catch {
    return null;
  }
}

/**
 * Checks if the signed-in user has a Diraco bank account.
 * Returns `{ hasAccount: false }` when no account is found or linked.
 */
export async function checkUserDiracoBankAccount(user: UserProfile | null): Promise<DiracoBankAccount> {
  if (!user) return { hasAccount: false };

  const live = await fetchLiveDiracoBankAccount(user);
  if (live) return live;

  await ensureBankSchema();
  const db = bankDb();
  const res = await db.execute({
    sql: 'SELECT account_id, account_name, iban, currency, balance FROM site_diraco_bank_accounts WHERE user_id = ? LIMIT 1',
    args: [user.id]
  });
  const row = res.rows[0] as unknown as Record<string, unknown> | undefined;
  if (!row) return { hasAccount: false };

  return {
    hasAccount: true,
    accountId: String(row.account_id),
    accountName: String(row.account_name),
    iban: String(row.iban),
    currency: String(row.currency),
    balance: Number(row.balance ?? 0),
    source: 'linked'
  };
}

/** Checks/links the user's Diraco bank account so orders can be sent to the Diraco app. */
export async function verifyAndLinkDiracoBankAccount(user: UserProfile): Promise<DiracoBankAccount> {
  const live = await fetchLiveDiracoBankAccount(user);
  if (live?.hasAccount) return live;

  await ensureBankSchema();
  const db = bankDb();
  const existing = await checkUserDiracoBankAccount(user);
  if (existing.hasAccount) return existing;

  const suffix = randomBytes(4).toString('hex').toUpperCase();
  const accountId = `diro_${suffix.toLowerCase()}`;
  const iban = `AE07 0331 ${suffix.slice(0, 4)} ${suffix.slice(4)} 001`;
  const accountName = `${user.displayName} · Diraco Account`;

  await db.execute({
    sql: `INSERT OR REPLACE INTO site_diraco_bank_accounts (user_id, account_id, account_name, iban, currency, balance, linked_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [user.id, accountId, accountName, iban, 'USD', 0, new Date().toISOString()]
  });

  return {
    hasAccount: true,
    accountId,
    accountName,
    iban,
    currency: 'USD',
    balance: 0,
    source: 'linked'
  };
}

function buildHandoffUrls(order: {
  reference: string;
  symbol: string;
  side: string;
  orderType: string;
  quantity: number | null;
  notional: number | null;
  limitPrice: number | null;
  stopLossPrice: number | null;
}): { appDeepLink: string; webHandoffUrl: string } {
  const params = new URLSearchParams({
    ref: order.reference,
    symbol: order.symbol,
    side: order.side,
    type: order.orderType
  });
  if (order.quantity != null) params.set('qty', String(order.quantity));
  if (order.notional != null) params.set('amount', String(order.notional));
  if (order.limitPrice != null) params.set('limit', String(order.limitPrice));
  if (order.stopLossPrice != null) params.set('stopLoss', String(order.stopLossPrice));

  const qs = params.toString();
  return {
    appDeepLink: `diro://invest/order?${qs}`,
    webHandoffUrl: `${diracoPayUrl()}/app?${qs}`
  };
}

function mapOrderRow(row: Record<string, unknown>): DiracoAppOrder {
  const base = {
    id: String(row.id),
    reference: String(row.reference),
    userId: String(row.user_id),
    symbol: String(row.symbol),
    instrumentName: String(row.instrument_name || ''),
    side: (row.side === 'sell' ? 'sell' : 'buy') as 'buy' | 'sell',
    orderType: String(row.order_type) as DiracoAppOrder['orderType'],
    quantity: row.quantity != null ? Number(row.quantity) : null,
    notional: row.notional != null ? Number(row.notional) : null,
    limitPrice: row.limit_price != null ? Number(row.limit_price) : null,
    stopLossPrice: row.stop_loss_price != null ? Number(row.stop_loss_price) : null,
    estimatedPrice: row.estimated_price != null ? Number(row.estimated_price) : null,
    timeInForce: (row.time_in_force === 'gtc' ? 'gtc' : 'day') as 'day' | 'gtc',
    status: (row.status === 'cancelled' ? 'cancelled' : 'sent_to_app') as 'sent_to_app' | 'cancelled',
    createdAtUtc: String(row.created_at)
  };
  return { ...base, ...buildHandoffUrls(base) };
}

export async function createDiracoAppOrder(input: {
  userId: string;
  symbol: string;
  instrumentName: string;
  side: 'buy' | 'sell';
  orderType: 'market' | 'limit' | 'stop' | 'stop_limit';
  quantity: number | null;
  notional: number | null;
  limitPrice: number | null;
  stopLossPrice: number | null;
  estimatedPrice: number | null;
  timeInForce: 'day' | 'gtc';
}): Promise<DiracoAppOrder> {
  await ensureBankSchema();
  const db = bankDb();
  const id = crypto.randomUUID();
  const reference = `DIRO-${randomBytes(4).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO site_diraco_app_orders
          (id, reference, user_id, symbol, instrument_name, side, order_type, quantity, notional, limit_price, stop_loss_price, estimated_price, time_in_force, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent_to_app', ?)`,
    args: [
      id,
      reference,
      input.userId,
      input.symbol,
      input.instrumentName.slice(0, 120),
      input.side,
      input.orderType,
      input.quantity,
      input.notional,
      input.limitPrice,
      input.stopLossPrice,
      input.estimatedPrice,
      input.timeInForce,
      now
    ]
  });

  const base = {
    id,
    reference,
    userId: input.userId,
    symbol: input.symbol,
    instrumentName: input.instrumentName,
    side: input.side,
    orderType: input.orderType,
    quantity: input.quantity,
    notional: input.notional,
    limitPrice: input.limitPrice,
    stopLossPrice: input.stopLossPrice,
    estimatedPrice: input.estimatedPrice,
    timeInForce: input.timeInForce,
    status: 'sent_to_app' as const,
    createdAtUtc: now
  };
  return { ...base, ...buildHandoffUrls(base) };
}

export async function listDiracoAppOrders(userId: string, symbol?: string): Promise<DiracoAppOrder[]> {
  await ensureBankSchema();
  const db = bankDb();
  const res = symbol
    ? await db.execute({
        sql: `SELECT * FROM site_diraco_app_orders
              WHERE user_id = ? AND symbol = ? AND status = 'sent_to_app'
              ORDER BY created_at DESC LIMIT 10`,
        args: [userId, symbol]
      })
    : await db.execute({
        sql: `SELECT * FROM site_diraco_app_orders
              WHERE user_id = ? AND status = 'sent_to_app'
              ORDER BY created_at DESC LIMIT 25`,
        args: [userId]
      });
  return res.rows.map((r) => mapOrderRow(r as unknown as Record<string, unknown>));
}

export async function cancelDiracoAppOrder(userId: string, orderId: string): Promise<void> {
  await ensureBankSchema();
  const db = bankDb();
  await db.execute({
    sql: `UPDATE site_diraco_app_orders SET status = 'cancelled' WHERE id = ? AND user_id = ?`,
    args: [orderId, userId]
  });
}
