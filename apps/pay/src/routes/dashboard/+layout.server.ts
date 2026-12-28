import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { readReceipts, TEST_MODE } from '$lib/server/store';
import { bank, bankConfigured, BankError, chooseCustomer, CUSTOMER_COOKIE } from '$lib/server/bank';
import type { BankMembership, BankOverview } from '$lib/bank';

/**
 * Every dashboard page needs a signed-in payer; signed-out visitors go to sign-in first.
 * Loads the payer's banking customers (Personal and any businesses), the one chosen with the switch, and its overview
 * (balances, accounts and wallets) for all dashboard pages.
 */
export const load: LayoutServerLoad = async ({ locals, cookies, url, depends }) => {
  if (!locals.user) redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
  depends('bank:overview');
  const receipts = await readReceipts(cookies, locals.user);
  let memberships: BankMembership[] = [];
  let membership: BankMembership | null = null;
  let overview: BankOverview | null = null;
  let bankError: string | null = null;
  if (bankConfigured()) {
    try {
      memberships = await bank.memberships(locals.user);
      // Personal or one of the payer's businesses, as the switch left it.
      membership = chooseCustomer(memberships, cookies.get(CUSTOMER_COOKIE));
      if (membership && membership.status !== 'closed') overview = await bank.overview(locals.user, membership.reference);
    } catch (e) {
      bankError = e instanceof BankError ? e.message : 'Banking is unavailable right now.';
    }
  }
  return { receipts, testMode: TEST_MODE, bankConfigured: bankConfigured(), memberships, membership, overview, bankError };
};
