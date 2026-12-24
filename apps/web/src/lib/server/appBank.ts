import { error } from '@sveltejs/kit';
import type { UserProfile } from '@arabicdiraco/sdk';
import { bank, bankConfigured, BankError, chooseCustomer, diroUrl, moneyText, type BankAccount, type BankActivity } from './bank';

/** What the iPhone app shows of Diraco Pay. Installed apps can't be updated at once: only add fields, never rename or remove one. */

const account = (a: BankAccount) => ({
  id: a.id,
  name: a.name,
  number: a.number,
  currency: a.currency,
  status: a.status,
  available: moneyText(a.balance.available, a.currency),
  held: /[1-9]/.test(a.balance.held) ? moneyText(a.balance.held, a.currency) : null
});

const activity = (a: BankActivity) => ({
  id: a.postingId,
  kind: a.kind,
  text: a.description,
  amount: moneyText(a.amount, a.currency),
  incoming: !a.amount.startsWith('-'),
  date: new Date(a.postedAtUtc).toISOString()
});

/** Answers a bank that can't be reached with 503, so the app offers to try again instead of showing an empty bank. */
async function orError<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof BankError) throw error(err.status, 'The bank can’t be reached right now.');
    throw err;
  }
}

/** `state`: "off" when this server has no bank, "none" when the person has no account there, else "open". */
export const appBank = (user: UserProfile, chosen: string | null) =>
  orError(async () => {
    const none = { customer: null, customers: [], accounts: [], recent: [], cards: [], links: [], waiting: 0, isTest: true, diro: diroUrl() };
    if (!bankConfigured()) return { state: 'off', ...none };
    const list = await bank.memberships(user);
    const mine = chooseCustomer(list, chosen);
    if (!mine) return { state: 'none', ...none };
    // Someone who may only look gets no payment links from the bank; that isn't a failure.
    const [overview, cards, links] = await Promise.all([
      bank.overview(user, mine.reference),
      bank.cards(user, mine.reference),
      bank.paymentLinks(user, mine.reference).catch((err) => {
        if (err instanceof BankError && err.status === 403) return [];
        throw err;
      })
    ]);
    const who = (m: typeof mine) => ({ id: m.reference, name: m.displayName, type: m.type, status: m.status });
    return {
      state: 'open',
      customer: who(mine),
      customers: list.filter((m) => m.status !== 'closed').map(who),
      accounts: overview.accounts.map(account),
      recent: overview.recent.map(activity),
      cards: cards
        .filter((c) => c.status !== 'cancelled')
        .map((c) => ({
          id: c.id,
          holder: c.holderName,
          brand: c.brand,
          form: c.form,
          last4: c.last4,
          expiry: c.expiry,
          status: c.status,
          dailyLimit: c.dailyLimit && moneyText(c.dailyLimit, c.currency),
          monthlyLimit: c.monthlyLimit && moneyText(c.monthlyLimit, c.currency),
          online: c.onlinePayments,
          contactless: c.contactless
        })),
      links: links.map((l) => ({
        id: l.id,
        title: l.title,
        amount: l.amount && moneyText(l.amount, l.currency),
        status: l.status,
        reusable: l.reusable,
        payments: l.paymentCount,
        paid: moneyText(l.paid, l.currency),
        url: diroUrl() && `${diroUrl()}/l/${encodeURIComponent(l.code)}`
      })),
      waiting: overview.pendingApprovals,
      isTest: overview.sandbox.simulated,
      diro: diroUrl()
    };
  });

export const appBankAccount = (user: UserProfile, chosen: string | null, id: string, page: number) =>
  orError(async () => {
    if (!bankConfigured()) throw new BankError(503);
    const mine = chooseCustomer(await bank.memberships(user), chosen);
    if (!mine) throw new BankError(404);
    const [receive, moves] = await Promise.all([bank.receive(user, mine.reference, id), bank.activity(user, mine.reference, id, page)]);
    return {
      number: receive.accountNumber,
      addresses: receive.addresses.map((a) => ({ network: a.network, address: a.address })),
      activity: moves.items.map(activity),
      more: moves.page * moves.pageSize < moves.total
    };
  });
