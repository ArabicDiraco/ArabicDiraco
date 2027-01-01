import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchPackages } from '$lib/server/supplier/packages';
import { sellers } from '$lib/server/supplier/settings';
import { getPlan } from '$lib/server/telebeyStore';

/** What a supplier sells, to pick a package from by hand. With `plan` the closest to that plan come first, and `q` looks for words. */
export const GET: RequestHandler = async ({ url }) => {
  const id = url.searchParams.get('supplier') ?? '';
  if (!sellers().includes(id)) return json({ error: 'This supplier isn’t connected.' }, { status: 404 });
  const plan = await getPlan(url.searchParams.get('plan') ?? '');
  return json(await searchPackages(id, plan, (url.searchParams.get('q') ?? '').slice(0, 100)));
};
