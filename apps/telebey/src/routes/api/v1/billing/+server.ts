import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { myOrders } from '$lib/server/cardPayment';
import { getCompany } from '$lib/server/company';
import { canLocals } from '$lib/server/core/rbac';
import { listOrders } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const [company] = await Promise.all([getCompany()]);
  if (canLocals(event.locals, 'billing:read_all')) {
    const orders = await listOrders();
    return v1Ok(event, { scope: 'admin', seller: company, count: orders.length, invoices: orders }, 200, {
      'cache-control': 'private, no-store'
    });
  }
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const orders = await myOrders(user);
  return v1Ok(event, { scope: 'customer', seller: company, count: orders.length, invoices: orders }, 200, {
    'cache-control': 'private, no-store'
  });
};
