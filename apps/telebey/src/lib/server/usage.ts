import { lineLabel, notify } from './notices';
import { getDb, listSims, type ApiSim } from './telebeyStore';

export interface Reading {
  /** Used in the current package. */
  usedMb: number;
  /** The supplier's own counter, when that runs on from one package to the next. */
  counterMb?: number;
  source: 'admin' | 'supplier';
  country?: string;
  network?: string;
  at?: string;
  /** The supplier's own use per day and country. */
  days?: { day: string; country: string; usedMb: number }[];
}

/** What a line may still use, in MB. -1 is unlimited, 0 is nothing because its plan is over or used up, and null is unknown. */
export function dataLeft(sim: ApiSim, now = Date.now()): number | null {
  if (sim.expiresAt && Date.parse(sim.expiresAt) < now) return 0;
  const limit = sim.planDataLimitMb;
  return limit === null || limit < 0 ? limit : Math.max(0, limit - sim.dataUsedMb);
}

/** The same as a place on the counter of a supplier that only counts per month. */
export function counterLimit(sim: ApiSim): number | null {
  const left = dataLeft(sim);
  return left === null || left <= 0 ? left : (sim.readingMb ?? 0) + left;
}

/** Turns a new place on such a counter into what the package has used. The counter starts again every month. */
export function fromCounter(sim: ApiSim, counterMb: number): Pick<Reading, 'usedMb' | 'counterMb'> {
  const now = Math.round(counterMb);
  const before = sim.readingMb ?? 0;
  return { usedMb: Math.max(0, sim.dataUsedMb + (now < before / 2 ? now : now - before)), counterMb: now };
}

/**
 * Saves how much a line has used in this period, and what that adds to the day. History only holds measured
 * differences, so it starts at the first reading and has gaps where nobody measured.
 */
export async function applyUsage(sim: ApiSim, r: Reading): Promise<void> {
  const at = r.at ?? new Date().toISOString();
  // An answer that was overtaken by a newer one.
  if (r.source === 'supplier' && sim.usageAt && at < sim.usageAt) return;
  const used = Math.round(r.usedMb);
  // A supplier's counter that falls back a lot has started again. A small drop, or Admin lowering it, is a correction.
  // Right after a renewal (no reading yet) any drop means it started again.
  const ownCount = r.source === 'supplier' && r.counterMb === undefined;
  const before = ownCount ? (sim.readingMb ?? sim.dataUsedMb) : sim.dataUsedMb;
  const restarted = ownCount && used < (sim.usageAt ? before / 2 : before);
  const added = restarted ? used : used - before;
  const country = r.country ?? sim.country;
  const db = await getDb();
  if (r.days?.length) {
    const from = r.days.reduce((a, d) => (d.day < a ? d.day : a), at.slice(0, 10));
    await db.batch([
      { sql: 'DELETE FROM telebey_usage WHERE sim_id = ? AND day >= ?', args: [sim.id, from] },
      ...r.days.map((d) => ({
        sql: 'INSERT INTO telebey_usage (sim_id, day, country, used_mb) VALUES (?, ?, ?, ?) ON CONFLICT(sim_id, day, country) DO UPDATE SET used_mb = used_mb + excluded.used_mb',
        args: [sim.id, d.day, d.country, Math.round(d.usedMb)]
      }))
    ], 'write');
  } else if (added !== 0) {
    await db.execute({
      sql: `INSERT INTO telebey_usage (sim_id, day, country, used_mb) VALUES (?, ?, ?, ?)
        ON CONFLICT(sim_id, day, country) DO UPDATE SET used_mb = MAX(0, used_mb + ?)`,
      args: [sim.id, at.slice(0, 10), country, Math.max(0, added), added]
    });
  }
  await db.execute({
    sql: 'UPDATE telebey_sims SET data_used_mb = ?, reading_mb = ?, usage_at = ?, usage_source = ?, country = ?, network = ?, updated_at = ? WHERE id = ?',
    args: [used, r.counterMb ?? used, at, r.source, country, r.network ?? sim.network, new Date().toISOString(), sim.id]
  });
  await warn({ ...sim, dataUsedMb: used });
}

/** 50, 75, 90 and 100%. Only the highest one reached, and each once per period and allowance. */
async function warn(sim: ApiSim): Promise<void> {
  const limit = sim.planDataLimitMb ?? -1;
  if (sim.status !== 'active' || limit <= 0) return;
  const level = ([100, 90, 75, 50] as const).find((l) => sim.dataUsedMb >= (limit * l) / 100);
  if (!level) return;
  const left = (Math.max(0, limit - sim.dataUsedMb) / 1024).toFixed(1).replace(/\.0$/, '');
  await notify(sim, `usage${level}`, { line: lineLabel(sim), left }, `usage:${sim.id}:${sim.expiresAt}:${limit}:${level}`, sim.id);
}

/** Three days before a plan ends, and when it has. */
export async function checkEndings(now = Date.now()): Promise<void> {
  for (const s of await listSims()) {
    if (s.status !== 'active' || !s.expiresAt || s.hidden) continue;
    const left = Date.parse(s.expiresAt) - now;
    if (left > 3 * 86_400_000 || left < -3 * 86_400_000) continue;
    const kind = left > 0 ? 'expiring' : 'ended';
    await notify(s, kind, { line: lineLabel(s), date: s.expiresAt }, `${kind}:${s.id}:${s.expiresAt}`, s.id);
  }
}

export interface UsageDay { simId: string; day: string; country: string; usedMb: number }

/** Use per line, day and country. Days are UTC. */
export async function usageHistory(simIds: string[], days = 366): Promise<UsageDay[]> {
  if (!simIds.length) return [];
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const res = await db.execute({
    sql: `SELECT * FROM telebey_usage WHERE used_mb > 0 AND day >= ? AND sim_id IN (${simIds.map(() => '?').join()}) ORDER BY day`,
    args: [since, ...simIds]
  });
  return res.rows.map((r) => ({ simId: String(r.sim_id), day: String(r.day), country: String(r.country), usedMb: Number(r.used_mb) }));
}
