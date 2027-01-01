import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { CITIES } from '$lib/data/cities';
import { managedBy } from '$lib/server/business';
import { listAreas } from '$lib/server/homes';
import { askForAddress, homenetPackages, homenetRouters, homesForPage } from '$lib/server/homenet';
import { TOO_MANY, tooManyBy } from '$lib/server/limit';
import { homenetCountries, notHere } from '$lib/server/open';
import { deliveryCents } from '$lib/server/payments';
import { sorry } from '$lib/server/sorry';

/** Where HomeNet works, what it costs, and the addresses of whoever asks. */
export const GET: RequestHandler = async ({ locals }) => {
  const [areas, packages, routers, businesses] = await Promise.all([listAreas(), homenetPackages(), homenetRouters(), locals.user ? managedBy(locals.user) : []]);
  return json(
    {
      areas: areas.map(({ id, country, city, name, status }) => ({ id, country, city, name, status })),
      countries: homenetCountries(areas), cities: CITIES,
      packages, routers, deliveryCents: deliveryCents(),
      companies: businesses.filter((b) => b.state === 'approved').map(({ id, name }) => ({ id, name })),
      homes: locals.user ? await homesForPage(locals.user, businesses.map((b) => b.id)) : []
    },
    { headers: { 'cache-control': 'private, no-store' } }
  );
};

/** Asks for an address. The answer is a yes, not yet, no, or that a person looks. */
export const POST: RequestHandler = async (event) => {
  const { locals, request } = event;
  if (!locals.user) return json({ error: 'Sign in first, so we can keep a place for you.' }, { status: 401 });
  const no = notHere(event);
  if (no) return no;
  if (tooManyBy(locals.user.id, 'homenet', 30)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const home = await askForAddress(await request.json(), locals.user);
    return json({ home: { id: home.id, state: home.state, reason: home.reason, heldUntil: home.heldUntil } });
  } catch (err) {
    return sorry(err, 'We couldn’t check this address. Try again.');
  }
};
