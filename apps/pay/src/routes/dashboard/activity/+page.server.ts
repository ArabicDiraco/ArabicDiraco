import type { PageServerLoad } from './$types';
import { bank } from '$lib/server/bank';
import type { BankActivity, BankPage } from '$lib/bank';

const PAGE_SIZE = 25;

/** Every posting on the payer's accounts and wallets, newest first; filter per account, page by page. */
export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { overview } = await parent();
  const empty: BankPage<BankActivity> = { items: [], total: 0, page: 1, pageSize: PAGE_SIZE };
  if (!locals.user || overview?.customer.status !== 'active') return { activity: empty, accountId: null as string | null, failed: false };
  const accountId = overview.accounts.find((a) => a.id === url.searchParams.get('account'))?.id ?? null;
  const page = Math.max(1, Math.min(1000, Number(url.searchParams.get('page')) || 1));
  try {
    const activity = await bank.activity(locals.user, overview.customer.reference, { accountId: accountId ?? undefined, page, pageSize: PAGE_SIZE });
    return { activity, accountId, failed: false };
  } catch {
    return { activity: { ...empty, page }, accountId, failed: true };
  }
};
