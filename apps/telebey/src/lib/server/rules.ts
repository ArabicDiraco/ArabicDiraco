import { getDb, logAudit } from './telebeyStore';

/** What the site says yes or no with, all by itself, for HomeNet and for companies. Admin changes them. */
const START = {
  /** Addresses one account can have HomeNet at. A company counts them as lines. */
  homesPerAccount: 3,
  /** Days that a place is kept for somebody who was told yes and hasn't ordered. */
  holdDays: 14,
  /** Lines for a company whose owner has a confirmed address of their own domain, and for one with a free address such as Gmail. */
  businessLines: 50,
  businessLinesFree: 5
};
export type Rules = typeof START;

const LIMITS: Record<keyof Rules, [number, number]> = { homesPerAccount: [1, 100], holdDays: [1, 90], businessLines: [1, 10_000], businessLinesFree: [0, 10_000] };
const NAMES = Object.keys(START) as (keyof Rules)[];
const fits = (name: keyof Rules, value: unknown): value is number => Number.isInteger(value) && (value as number) >= LIMITS[name][0] && (value as number) <= LIMITS[name][1];

export async function getRules(): Promise<Rules> {
  const row = (await (await getDb()).execute("SELECT value FROM telebey_meta WHERE key = 'rules'")).rows[0];
  const saved = row ? (JSON.parse(String(row.value)) as Partial<Rules>) : {};
  return Object.fromEntries(NAMES.map((name) => [name, fits(name, saved[name]) ? saved[name] : START[name]])) as Rules;
}

export async function saveRules(input: Record<string, unknown>, actor: string): Promise<Rules> {
  const next = await getRules();
  for (const name of NAMES) {
    if (input[name] === undefined) continue;
    if (!fits(name, input[name])) throw new Error(`Choose a whole number from ${LIMITS[name][0]} to ${LIMITS[name][1]}.`);
    next[name] = input[name];
  }
  await (await getDb()).execute({
    sql: "INSERT INTO telebey_meta (key, value) VALUES ('rules', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    args: [JSON.stringify(next)]
  });
  await logAudit(actor, 'EDIT_RULES', 'rules', NAMES.map((name) => `${name} ${next[name]}`).join(', '));
  return next;
}
