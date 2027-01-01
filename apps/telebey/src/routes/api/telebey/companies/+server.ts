import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { businessesOf, checksOf, maxLines, openBusiness } from '$lib/server/business';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';
import { notHere } from '$lib/server/open';
import { sorry } from '$lib/server/sorry';

/** The companies that this member belongs to. */
export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const items = (await businessesOf(locals.user)).map(({ business, role }) => ({ id: business.id, name: business.name, state: business.state, role }));
  return json({ items }, { headers: { 'cache-control': 'private, no-store' } });
};

/** Signs a company up. The site says at once whether it can start. */
export const POST: RequestHandler = async (event) => {
  const { locals, request } = event;
  if (!locals.user) return json({ error: 'Sign in first, so we know whose company it is.' }, { status: 401 });
  const no = notHere(event);
  if (no) return no;
  if (tooManyBy(locals.user.id, 'company', 20)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const b = await openBusiness(await request.json(), locals.user);
    return json({ company: { id: b.id, name: b.name, state: b.state, reason: b.reason, max: await maxLines(b), checks: checksOf(b) } }, { status: 201 });
  } catch (err) {
    return sorry(err, 'We couldn’t check your company. Try again.');
  }
};
