import type { InValue, Row } from '@libsql/client';
import type { Member } from './ownEmail';
import { getDb, type ApiSim } from './telebeyStore';

/** The addresses that customers asked HomeNet for, and the areas where it works. What decides about them is in homenet.ts. */

export interface Area {
  id: string;
  country: string;
  city: string;
  /** Empty: the whole city. */
  name: string;
  status: 'open' | 'soon' | 'closed';
  /** How many homes the network can take there. Null: no limit. */
  homesMax: number | null;
}

/**
 * approved  A place is kept for them until `heldUntil`. They can order.
 * ordered   There is an order, and after that a line.
 * waiting   Not yet. They hear it as soon as it can.
 * check     A person looks at it, in Admin.
 * refused   A person said no.
 * ended     Not ordered in time, moved away, or the line ended.
 */
export type HomeState = 'approved' | 'ordered' | 'waiting' | 'check' | 'refused' | 'ended';
/**
 * Why. `area`: we don't know this area, or HomeNet doesn't come there. `soon`: it isn't open yet. `full`: no places left. `double`: somebody
 * else has this address. `person`: somebody in Admin decided. `held`: not ordered in time. `moved`, `line`: the line went away or ended.
 */
export type HomeReason = '' | 'area' | 'soon' | 'full' | 'double' | 'person' | 'held' | 'moved' | 'line';
export type HomeKind = 'apartment' | 'villa' | 'office';

export interface Home {
  id: string;
  userId: string | null;
  userEmail: string;
  userName: string;
  businessId: string | null;
  kind: HomeKind;
  country: string;
  city: string;
  areaId: string | null;
  area: string;
  building: string;
  unit: string;
  /** The address in one way of writing, to see that two are the same. */
  place: string;
  state: HomeState;
  reason: HomeReason;
  heldUntil: string | null;
  orderId: string | null;
  simId: string | null;
  decidedBy: string;
  decidedAt: string;
  createdAt: string;
}

const orNull = (v: unknown) => (v === null || v === undefined ? null : String(v));

export const rowToHome = (r: Row): Home => ({
  id: String(r.id), userId: orNull(r.user_id), userEmail: String(r.user_email), userName: String(r.user_name), businessId: orNull(r.business_id),
  kind: String(r.kind) as HomeKind, country: String(r.country), city: String(r.city), areaId: orNull(r.area_id), area: String(r.area), building: String(r.building), unit: String(r.unit),
  place: String(r.place), state: String(r.state) as HomeState, reason: String(r.reason) as HomeReason, heldUntil: orNull(r.held_until), orderId: orNull(r.order_id), simId: orNull(r.sim_id),
  decidedBy: String(r.decided_by), decidedAt: String(r.decided_at), createdAt: String(r.created_at)
});

/** What people call it: “Marina Gate 1, 1404”. */
export const placeName = (h: Pick<Home, 'building' | 'unit' | 'area' | 'city'>): string => [h.building, h.unit].filter(Boolean).join(', ') || h.area || h.city;

export async function listAreas(): Promise<Area[]> {
  const res = await (await getDb()).execute('SELECT * FROM telebey_areas ORDER BY country, city, name');
  return res.rows.map((r) => ({
    id: String(r.id), country: String(r.country), city: String(r.city), name: String(r.name), status: String(r.status) as Area['status'], homesMax: r.homes_max === null ? null : Number(r.homes_max)
  }));
}

/** `where` is part of a question to the database, never something a visitor typed. */
export async function findHomes(where: string, args: InValue[]): Promise<Home[]> {
  return (await (await getDb()).execute({ sql: `SELECT * FROM telebey_homes WHERE ${where}`, args })).rows.map(rowToHome);
}

/** Their own addresses, and the ones of the companies they manage. */
export const homesOf = (user: Member, businessIds: string[]): Promise<Home[]> =>
  findHomes(`user_id = ?${businessIds.length ? ` OR business_id IN (${businessIds.map(() => '?').join()})` : ''} ORDER BY created_at DESC`, [user.id, ...businessIds]);

export const homeOfSim = async (simId: string): Promise<Home | null> => (await findHomes('sim_id = ? ORDER BY created_at DESC LIMIT 1', [simId]))[0] ?? null;

/** A paid order got its SIM. The line is called after the address, so nobody has to guess which one it is. */
export async function homeGotSim(homeId: string, simId: string): Promise<void> {
  const db = await getDb();
  const home = (await findHomes('id = ?', [homeId]))[0];
  if (!home) return;
  await db.batch([
    { sql: 'UPDATE telebey_homes SET sim_id = ? WHERE id = ?', args: [simId, homeId] },
    { sql: "UPDATE telebey_sims SET nickname = ? WHERE id = ? AND nickname = ''", args: [placeName(home).slice(0, 30), simId] }
  ], 'write');
}

/** An order was cancelled. What wasn't sent yet can be ordered again: the place stays theirs for a few days. */
export async function homeOrderGone(orderId: string, sent: boolean): Promise<void> {
  const now = new Date();
  await (await getDb()).execute({
    sql: 'UPDATE telebey_homes SET state = ?, reason = ?, held_until = ?, order_id = NULL, sim_id = NULL, decided_at = ? WHERE order_id = ?',
    args: [sent ? 'ended' : 'approved', sent ? 'line' : '', sent ? null : new Date(now.getTime() + 3 * 86_400_000).toISOString(), now.toISOString(), orderId]
  });
}

/** Lines at an address, for a list of lines: by the id of the line. */
export async function homesOfLines(sims: Pick<ApiSim, 'id'>[]): Promise<Map<string, Home>> {
  if (!sims.length) return new Map();
  const homes = await findHomes(`sim_id IN (${sims.map(() => '?').join()}) ORDER BY created_at`, sims.map((s) => s.id));
  return new Map(homes.map((h) => [h.simId!, h]));
}
