import { accountsOf } from './deleteCustomer';
import { sentNotices } from './notices';
import { listDevices } from './sessions';
import { deleteRequests, listMessages } from './telebeySiteStore';
import { forAdmin, getDb, listOrders, listPlans, listSims, type ApiOrder } from './telebeyStore';

const counts = (o: ApiOrder) => o.status === 'paid' || o.status === 'fulfilled';

export interface Customer {
  email: string; name: string; phone: string; lines: number; activeLines: number; orders: number; spentCents: number; since: string;
  /** How many accounts sign in with this address. More than one: somebody may be using an address that isn't theirs. */
  accounts: number;
  /** When they asked to delete their account. */
  deleteAskedAt: string | null;
}

/** Everybody with a line or an order, or who saved settings. One row per email address. */
export async function listCustomers(): Promise<Customer[]> {
  const db = await getDb();
  // First, because it also makes the tables the last query reads.
  const leaving = await deleteRequests();
  const [sims, orders, profiles] = await Promise.all([listSims(), listOrders(), db.execute('SELECT * FROM telebey_user_profiles')]);
  const all = new Map<string, Customer>();
  const accounts = new Map<string, Set<string>>();
  const of = (email: string, name: string, at: string, userId: unknown) => {
    const key = email.trim().toLowerCase();
    if (!key) return null;
    const c = all.get(key) ?? { email: key, name: '', phone: '', lines: 0, activeLines: 0, orders: 0, spentCents: 0, since: at, accounts: 0, deleteAskedAt: null };
    c.name ||= name;
    if (at < c.since) c.since = at;
    if (userId) c.accounts = (accounts.get(key) ?? accounts.set(key, new Set()).get(key)!).add(String(userId)).size;
    all.set(key, c);
    return c;
  };
  for (const o of orders) {
    const c = of(o.userEmail, o.userName, o.createdAt, o.userId);
    if (!c) continue;
    c.orders++;
    if (counts(o)) c.spentCents += o.totalCents - o.refundedCents;
    c.phone ||= o.shipping?.phone ?? '';
  }
  for (const s of sims) {
    if (s.status === 'stock') continue;
    const c = of(s.userEmail, s.userName, s.updatedAt, s.userId);
    if (!c) continue;
    c.lines++;
    if (s.status === 'active') c.activeLines++;
  }
  for (const p of profiles.rows) {
    const c = of(String(p.email ?? ''), String(p.display_name ?? ''), String(p.updated_at), p.user_id);
    if (c && p.phone) c.phone = String(p.phone);
  }
  for (const m of leaving) {
    const c = of(m.email, m.name, m.createdAt, m.userId);
    if (c) c.deleteAskedAt ??= m.createdAt;
  }
  return [...all.values()].sort((a, b) => Number(!!b.deleteAskedAt) - Number(!!a.deleteAskedAt) || b.since.localeCompare(a.since));
}

export async function customerDetail(email: string) {
  const mine = <T extends { userEmail: string }>(items: T[]) => items.filter((i) => i.userEmail.toLowerCase() === email);
  const [customers, sims, orders, messages, notices, accounts] = await Promise.all([
    listCustomers(), listSims(), listOrders(), listMessages(), sentNotices(email, 30), accountsOf(email)
  ]);
  const customer = customers.find((c) => c.email === email);
  if (!customer) return null;
  return {
    customer,
    accounts: await Promise.all(accounts.map(async (a) => ({ ...a, devices: await listDevices(a.userId) }))),
    sims: mine(sims).filter((s) => s.status !== 'stock').map(forAdmin),
    orders: mine(orders),
    messages: messages.filter((m) => m.email.toLowerCase() === email),
    notices
  };
}

/**
 * A few totals for a message to the team. They mean the same as on the Statistics page, but the database does the counting, so asking
 * often is no trouble.
 */
export async function keyFigures() {
  const db = await getDb();
  await deleteRequests(); // makes the website's tables if nobody has opened a page yet
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [orders, sims, messages, customers] = (await db.batch([
    {
      sql: `SELECT COUNT(*) AS n, TOTAL(new) AS fresh, TOTAL(paid * cents) AS revenue, TOTAL(paid * new) AS paidFresh, TOTAL(paid * new * cents) AS revenueFresh
        FROM (SELECT created_at >= ? AS new, status IN ('paid', 'fulfilled') AS paid, total_cents - refunded_cents AS cents FROM telebey_orders)`,
      args: [since]
    },
    "SELECT TOTAL(sim_type = 'esim') AS esims, TOTAL(sim_type = 'physical') AS cards FROM telebey_sims WHERE status = 'active'",
    "SELECT COUNT(*) AS n, TOTAL(status <> 'resolved') AS open FROM telebey_messages",
    `SELECT COUNT(*) AS n FROM (
      SELECT lower(trim(user_email)) AS email FROM telebey_orders
      UNION SELECT lower(trim(user_email)) FROM telebey_sims WHERE status <> 'stock'
      UNION SELECT lower(trim(email)) FROM telebey_user_profiles
      UNION SELECT lower(trim(email)) FROM telebey_messages WHERE kind = 'delete' AND status <> 'resolved'
    ) WHERE email <> ''`
  ], 'read')).map((r) => r.rows[0]);
  return {
    ordersTotal: Number(orders.n),
    ordersLast24h: Number(orders.fresh),
    paidOrdersLast24h: Number(orders.paidFresh),
    revenueTotalCents: Number(orders.revenue),
    revenueLast24hCents: Number(orders.revenueFresh),
    activeEsims: Number(sims.esims),
    activePhysicalSims: Number(sims.cards),
    customers: Number(customers.n),
    supportTicketsTotal: Number(messages.n),
    openSupportTickets: Number(messages.open)
  };
}

/** The figures on Admin's Statistics page. Everything is counted from orders, lines and readings; nothing is estimated. */
export async function statistics() {
  const db = await getDb();
  const [customers, sims, orders, plans, byMonth, byCountry] = await Promise.all([
    listCustomers(), listSims(), listOrders(), listPlans(true),
    db.execute('SELECT substr(day, 1, 7) AS month, SUM(used_mb) AS mb FROM telebey_usage GROUP BY month'),
    db.execute("SELECT country, SUM(used_mb) AS mb, COUNT(DISTINCT sim_id) AS sims FROM telebey_usage WHERE country != '' GROUP BY country HAVING mb > 0 ORDER BY mb DESC LIMIT 10")
  ]);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7);
  });
  const revenue = new Map(months.map((m) => [m, 0]));
  const used = new Map(byMonth.rows.map((r) => [String(r.month), Number(r.mb)]));
  const packages = new Map<string, { name: string; sold: number; cents: number }>();
  let soldMb = 0;
  let soldUnlimited = 0;
  const paid = orders.filter(counts);
  for (const o of paid) {
    const month = o.createdAt.slice(0, 7);
    if (revenue.has(month)) revenue.set(month, revenue.get(month)! + o.totalCents - o.refundedCents);
    for (const item of o.items) {
      const plan = plans.find((p) => p.id === item.id);
      if (!plan) continue;
      if (plan.dataLimitMb < 0) soldUnlimited += item.quantity;
      else soldMb += plan.dataLimitMb * item.quantity;
      const row = packages.get(plan.id) ?? { name: plan.name, sold: 0, cents: 0 };
      row.sold += item.quantity;
      row.cents += item.unitPrice * item.quantity;
      packages.set(plan.id, row);
    }
  }
  return {
    customers: customers.length,
    activeEsims: sims.filter((s) => s.status === 'active' && s.simType === 'esim').length,
    activeSims: sims.filter((s) => s.status === 'active' && s.simType === 'physical').length,
    soldMb,
    soldUnlimited,
    usedMb: [...used.values()].reduce((a, b) => a + b, 0),
    revenueCents: paid.reduce((n, o) => n + o.totalCents - o.refundedCents, 0),
    refundedCents: orders.reduce((n, o) => n + o.refundedCents, 0),
    months: months.map((month) => ({ month, revenueCents: revenue.get(month)!, usedMb: used.get(month) ?? 0 })),
    packages: [...packages.values()].sort((a, b) => b.sold - a.sold).slice(0, 10),
    countries: byCountry.rows.map((r) => ({ country: String(r.country), usedMb: Number(r.mb), lines: Number(r.sims) }))
  };
}
