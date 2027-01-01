import { getDb, logAudit } from './telebeyStore';

/** Who sells. Filled in under Admin > Go live, and shown on the legal pages, on About, in the footer and on invoices. */
export interface Company {
  name: string;
  address: string;
  registration: string;
  tax: string;
  email: string;
  phone: string;
}
const FIELDS = ['name', 'address', 'registration', 'tax', 'email', 'phone'] as const;

let cache: Company | null = null;

export async function getCompany(): Promise<Company> {
  if (cache) return cache;
  const row = (await (await getDb()).execute("SELECT value FROM telebey_meta WHERE key = 'company'")).rows[0];
  const saved = row ? (JSON.parse(String(row.value)) as Partial<Company>) : {};
  return (cache = Object.fromEntries(FIELDS.map((f) => [f, String(saved[f] ?? '')])) as unknown as Company);
}

export async function saveCompany(input: Record<string, unknown>, actor: string): Promise<Company> {
  const next = Object.fromEntries(FIELDS.map((f) => [f, String(input[f] ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)])) as unknown as Company;
  if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.email)) throw new Error('That email address isn’t complete.');
  if (!next.name && FIELDS.some((f) => next[f])) throw new Error('Enter the company’s name too.');
  await (await getDb()).execute({
    sql: "INSERT INTO telebey_meta (key, value) VALUES ('company', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    args: [JSON.stringify(next)]
  });
  cache = next;
  await logAudit(actor, 'EDIT_COMPANY', 'company', next.name || 'emptied');
  return next;
}

/** The lines under “Telebey” on an invoice. COMPANY_DETAILS is the older way to set them. */
export async function sellerLines(): Promise<string[]> {
  const c = await getCompany();
  if (!c.name) return (process.env.COMPANY_DETAILS ?? '').split('|').map((s) => s.trim()).filter(Boolean);
  return [c.name, c.address, c.registration, c.tax, c.email].filter(Boolean);
}
