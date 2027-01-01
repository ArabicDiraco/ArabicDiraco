import { ownedBy, type Member } from './ownEmail';
import { closeCheckout, pageOf, readCheckout, startCheckout, type StripeSession } from './payments';
import { markPaid } from './simFlow';
import { getDb, getOrder, listOrders, logAudit, type ApiOrder } from './telebeyStore';

/**
 * Every payment page that was opened for an order, in `telebey_payments`. An order never has two open
 * at once, so nobody pays twice, and we can ask Stripe ourselves when its message is late or gets lost.
 */

const setStatus = async (id: string, status: 'open' | 'closed') =>
  (await getDb()).execute({ sql: "UPDATE telebey_payments SET status = ? WHERE id = ? AND status <> 'paid'", args: [status, id] });

/** Books a payment Stripe says is in. Its message and our own question both end here, whichever comes first. */
export async function bookPayment(session: StripeSession): Promise<void> {
  const order = session.payment_status === 'paid' && session.metadata?.order_id ? await getOrder(session.metadata.order_id) : null;
  if (!order) return;
  let action = '';
  let problem = '';
  if (session.amount_total !== order.totalCents || session.currency?.toLowerCase() !== order.currency.toLowerCase()) {
    action = 'PAYMENT_MISMATCH';
    problem = `${session.id} paid ${session.amount_total} ${session.currency}. Check it by hand.`;
  } else {
    const now = await markPaid(order.id, 'stripe', session.id);
    if (now?.status === 'cancelled') {
      action = 'PAYMENT_ON_CANCELLED';
      problem = `${session.id} paid a cancelled order. Refund it in Stripe.`;
    } else if (now?.paymentRef !== session.id) {
      action = 'PAID_TWICE';
      problem = `${session.id} paid an order that was already paid. If the customer paid twice, refund this one in Stripe.`;
    }
  }
  const saved = await (await getDb()).execute({
    sql: `INSERT INTO telebey_payments (id, order_id, status, problem, created_at) VALUES (?, ?, 'paid', ?, ?)
      ON CONFLICT (id) DO UPDATE SET status = 'paid', problem = excluded.problem WHERE telebey_payments.status <> 'paid'`,
    args: [session.id, order.id, problem, new Date().toISOString()]
  });
  if (problem && saved.rowsAffected > 0) await logAudit('stripe', action, order.id, problem);
}

/** Asks Stripe about the payment page that is open for an order. Null when there is none, or when it led to nothing. */
async function look(order: ApiOrder): Promise<StripeSession | null> {
  const db = await getDb();
  const open = await db.execute({ sql: "SELECT id FROM telebey_payments WHERE order_id = ? AND status = 'open' ORDER BY created_at", args: [order.id] });
  for (const { id } of open.rows) {
    const session = await readCheckout(String(id));
    if (session?.payment_status === 'paid') {
      await bookPayment(session);
      return session;
    }
    // Some ways to pay take the bank a while: the page is done, the money isn't in yet.
    const intent = typeof session?.payment_intent === 'object' ? session.payment_intent?.status : undefined;
    if (session?.status === 'open' || (session?.status === 'complete' && intent === 'processing')) return session;
    await setStatus(String(id), 'closed');
  }
  return null;
}

const ON_ITS_WAY = 'Your payment is on its way. We’ll tell you when it’s in.';

const opening = new Map<string, Promise<string>>();

/** The page where a customer pays for an order. A page that is still open is used again, also when two ask at once. */
export function paymentPage(order: ApiOrder, origin: string): Promise<string> {
  const busy = opening.get(order.id) ?? findPage(order, origin).finally(() => opening.delete(order.id));
  opening.set(order.id, busy);
  return busy;
}

async function findPage(order: ApiOrder, origin: string): Promise<string> {
  const session = await look(order);
  if (session?.payment_status === 'paid') return origin + pageOf(order, true);
  if (session?.status === 'complete') throw new Error(ON_ITS_WAY);
  if (session) {
    if (session.url && (session.expires_at ?? 0) * 1000 > Date.now() + 10 * 60_000) return session.url;
    await closePage(session.id);
  }
  const page = await startCheckout(order, origin);
  await (await getDb()).execute({
    sql: "INSERT OR IGNORE INTO telebey_payments (id, order_id, status, created_at) VALUES (?, ?, 'open', ?)",
    args: [page.id, order.id, new Date().toISOString()]
  });
  return page.url;
}

async function closePage(id: string): Promise<void> {
  if (!(await closeCheckout(id))) throw new Error('This order just changed. Reload and try again.');
  await setStatus(id, 'closed');
}

/** Closes the payment page of an order that gets cancelled or is paid another way, so nobody can still pay there. */
export async function stopPayment(order: ApiOrder): Promise<void> {
  const session = await look(order).catch(() => null); // Stripe being down never keeps an order open
  if (session?.status === 'open') await closePage(session.id);
  else if (session && session.payment_status !== 'paid') throw new Error(ON_ITS_WAY);
}

/** Asks Stripe about orders that wait for a payment, at most five and four seconds. Gives back which ones the bank is still busy with. */
export async function lookAtPayments(orders: ApiOrder[]): Promise<Set<string>> {
  const paying = new Set<string>();
  const waiting = orders.filter((o) => o.status === 'processing').slice(0, 5);
  if (!waiting.length) return paying;
  const asked = waiting.map(async (o) => {
    const session = await look(o).catch(() => null);
    if (session?.status === 'complete') paying.add(o.id);
  });
  await Promise.race([Promise.all(asked), new Promise((done) => setTimeout(done, 4000))]);
  return paying;
}

/** A member's orders, after asking Stripe about the ones that wait for a payment. `paying`: the bank is still busy with it. */
export async function myOrders(user: Member): Promise<(ApiOrder & { paying: boolean })[]> {
  const who = ownedBy(user);
  let orders = await listOrders(who);
  const waiting = orders.some((o) => o.status === 'processing');
  const paying = await lookAtPayments(orders);
  if (waiting) orders = await listOrders(who);
  return orders.map((o) => ({ ...o, paying: o.status === 'processing' && paying.has(o.id) }));
}

/** Payments a person has to look at, by order. */
export async function paymentProblems(): Promise<Map<string, string>> {
  const res = await (await getDb()).execute("SELECT order_id, problem FROM telebey_payments WHERE problem <> '' ORDER BY created_at");
  const all = new Map<string, string>();
  for (const r of res.rows) all.set(String(r.order_id), [all.get(String(r.order_id)), String(r.problem)].filter(Boolean).join(' '));
  return all;
}

export async function problemHandled(orderId: string, actor: string): Promise<void> {
  const res = await (await getDb()).execute({ sql: "UPDATE telebey_payments SET problem = '' WHERE order_id = ? AND problem <> ''", args: [orderId] });
  if (res.rowsAffected > 0) await logAudit(actor, 'PAYMENT_CHECKED', orderId, 'Checked by hand.');
}
