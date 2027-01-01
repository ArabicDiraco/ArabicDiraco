import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { managedBy } from '$lib/server/business';
import { ownedBy } from '$lib/server/ownEmail';
import { listOrders, listSims } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const [companies, sims, orders] = await Promise.all([
    managedBy(user),
    listSims(ownedBy(user)),
    listOrders(ownedBy(user))
  ]);
  return v1Ok(
    event,
    {
      account: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        emailVerified: user.sure,
        market: event.locals.market
      },
      totals: {
        activeLines: sims.filter((s) => s.status === 'active').length,
        totalLines: sims.length,
        totalOrders: orders.length,
        companies: companies.length
      },
      companies
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
