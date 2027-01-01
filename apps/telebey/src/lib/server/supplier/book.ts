import type { InValue, Row } from '@libsql/client';
import { getDb } from '../telebeyStore';

/**
 * Every eSIM and every package we bought, or tried to buy. An order that gets no answer may have worked after all, so before anything is
 * bought it is written down here. Then it can be looked up later, also after the server stopped halfway.
 *
 * - asked    The question is on its way.
 * - unclear  No clear answer. It is looked up before anything else happens.
 * - waiting  Bought, and the supplier is still making it.
 * - bought   We have it, and the customer doesn't yet.
 * - done
 * - refused  Certainly not bought, so it may be tried again, anywhere.
 */
export type PurchaseState = 'asked' | 'unclear' | 'waiting' | 'bought' | 'done' | 'refused';

export interface PurchaseRow {
  /** Our order, its line, and which one of them. */
  key: string;
  supplier: string;
  what: 'esim' | 'package';
  code: string;
  /** -1 is unlimited, null when nobody knows. */
  dataMb: number | null;
  iccid: string;
  state: PurchaseState;
  /** How often somebody said no. */
  refusals: number;
  /** The supplier's own number for the order. */
  orderRef: string;
  /** The supplier's own number for the package on that eSIM. */
  packageRef: string;
  /** What was in the wallet just before. */
  beforeCents: number | null;
  costCents: number | null;
  askedAt: string;
  startsAt: string | null;
  endsAt: string | null;
  /** When the supplier said that 90% of it was used. */
  used90At: string | null;
  message: string;
}

const COLUMNS: Record<Exclude<keyof PurchaseRow, 'key'>, string> = {
  supplier: 'supplier', what: 'what', code: 'code', dataMb: 'data_mb', iccid: 'iccid', state: 'state', refusals: 'refusals', orderRef: 'order_ref', packageRef: 'package_ref',
  beforeCents: 'before_cents', costCents: 'cost_cents', askedAt: 'asked_at', startsAt: 'starts_at', endsAt: 'ends_at', used90At: 'used90_at', message: 'message'
};

const number = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const moment = (v: unknown): string | null => (v ? String(v) : null);
const read = (r: Row): PurchaseRow => ({
  key: String(r.key), supplier: String(r.supplier), what: r.what === 'esim' ? 'esim' : 'package', code: String(r.code), dataMb: number(r.data_mb), iccid: String(r.iccid),
  state: String(r.state) as PurchaseState, refusals: Number(r.refusals), orderRef: String(r.order_ref), packageRef: String(r.package_ref), beforeCents: number(r.before_cents),
  costCents: number(r.cost_cents), askedAt: String(r.asked_at), startsAt: moment(r.starts_at), endsAt: moment(r.ends_at), used90At: moment(r.used90_at), message: String(r.message)
});

async function find(where: string, args: InValue[]): Promise<PurchaseRow[]> {
  return (await (await getDb()).execute({ sql: `SELECT * FROM telebey_purchases WHERE ${where} ORDER BY asked_at`, args })).rows.map(read);
}

export const purchase = async (key: string): Promise<PurchaseRow | null> => (await find('key = ?', [key]))[0] ?? null;
/** Everything for one line of an order, such as three eSIMs of the same plan. */
export const purchasesOf = (ref: string): Promise<PurchaseRow[]> => find('key = ?1 OR substr(key, 1, length(?1) + 1) = ?1 || \':\'', [ref]);
/** What was bought for one eSIM, the first package first. */
export const packagesOn = (iccid: string): Promise<PurchaseRow[]> => find("iccid = ? AND state IN ('bought', 'done')", [iccid]);
export const withOrder = (supplier: string, orderRef: string): Promise<PurchaseRow[]> => find('supplier = ? AND order_ref = ?', [supplier, orderRef]);
/** Every order number of this supplier that we know. */
export async function knownOrders(supplier: string): Promise<Set<string>> {
  const res = await (await getDb()).execute({ sql: "SELECT DISTINCT order_ref FROM telebey_purchases WHERE supplier = ? AND order_ref <> ''", args: [supplier] });
  return new Set(res.rows.map((r) => String(r.order_ref)));
}

/** What else was bought there from that moment on, in cents. Null when nobody knows what one of them cost. */
export async function spentSince(supplier: string, askedAt: string, except: string): Promise<number | null> {
  const others = await find("supplier = ? AND asked_at >= ? AND key <> ? AND state IN ('bought', 'done', 'waiting', 'unclear', 'asked')", [supplier, askedAt, except]);
  if (others.some((o) => o.costCents === null || o.state === 'unclear' || o.state === 'asked')) return null;
  return others.reduce((n, o) => n + o.costCents!, 0);
}

export async function change(key: string, what: Partial<Omit<PurchaseRow, 'key'>>): Promise<void> {
  const set = Object.entries(what).filter(([, v]) => v !== undefined) as [keyof typeof COLUMNS, InValue][];
  if (!set.length) return;
  await (await getDb()).execute({ sql: `UPDATE telebey_purchases SET ${set.map(([name]) => `${COLUMNS[name]} = ?`).join(', ')} WHERE key = ?`, args: [...set.map(([, v]) => v), key] });
}

/** Writes down what is about to be bought. The number of refusals of an earlier try stays. */
export async function begin(what: Pick<PurchaseRow, 'key' | 'supplier' | 'what' | 'code' | 'dataMb' | 'iccid' | 'costCents'>): Promise<PurchaseRow> {
  await (await getDb()).execute({
    sql: `INSERT INTO telebey_purchases (key, supplier, what, code, data_mb, iccid, cost_cents, state, asked_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'asked', ?)
      ON CONFLICT(key) DO UPDATE SET supplier = excluded.supplier, code = excluded.code, data_mb = excluded.data_mb, iccid = excluded.iccid, cost_cents = excluded.cost_cents,
        state = 'asked', asked_at = excluded.asked_at, order_ref = '', package_ref = '', before_cents = NULL, message = ''`,
    args: [what.key, what.supplier, what.what, what.code, what.dataMb, what.iccid, what.costCents, new Date().toISOString()]
  });
  return (await purchase(what.key))!;
}
