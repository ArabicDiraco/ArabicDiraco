import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteCustomer } from '$lib/server/deleteCustomer';
import { customerDetail, listCustomers } from '$lib/server/insights';
import { sorry } from '$lib/server/sorry';

/** Every customer, or one of them with lines, orders and messages when `?email=` is given. */
export const GET: RequestHandler = async ({ url }) => {
  const email = url.searchParams.get('email')?.trim().toLowerCase();
  if (!email) return json({ items: await listCustomers() });
  const found = await customerDetail(email);
  return found ? json(found) : json({ error: 'Customer not found.' }, { status: 404 });
};

/** Deletes a customer for good: blocks their lines and removes everything that says who they are. `?user=` says which account, when more than one uses the address. */
export const DELETE: RequestHandler = async ({ url }) => {
  const email = url.searchParams.get('email')?.trim().toLowerCase();
  if (!email) return json({ error: 'Which customer?' }, { status: 400 });
  try {
    const done = await deleteCustomer(email, url.searchParams.get('user') ?? '');
    return done ? json(done) : json({ error: 'Customer not found.' }, { status: 404 });
  } catch (err) {
    return sorry(err, 'Could not delete this customer.', 409);
  }
};
