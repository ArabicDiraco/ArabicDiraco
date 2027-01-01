import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PERMIT_MISSING, readBody, readProperty } from '$lib/server/adminInput';
import { getPublicProfile } from '$lib/server/accountStore';
import { createProperty, isOnline, listProperties, type CreatePropertyInput } from '$lib/server/homenetStore';
import { arabicTexts, openProperty, PROPERTY_TEXTS } from '$lib/server/localize';

export const GET: RequestHandler = async ({ url, locals }) => {
  const num = (k: string) => {
    const v = url.searchParams.get(k);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const items = await listProperties({
    purpose: url.searchParams.get('purpose') || undefined,
    category: url.searchParams.get('category') || undefined,
    city: url.searchParams.get('city') || undefined,
    q: url.searchParams.get('q') || undefined,
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    minBeds: num('minBeds'),
    featuredOnly: url.searchParams.get('featured') === '1',
    status: url.searchParams.get('status') || undefined,
    includeAllStatuses: url.searchParams.get('all') === '1'
  });
  const headers = { 'cache-control': 'no-store' };
  if (!locals.admin) return json({ items: items.map(openProperty), total: items.length }, { headers });

  const owners = [...new Set(items.flatMap((p) => p.ownerId ?? []))];
  const people = new Map(
    (await Promise.all(owners.map(getPublicProfile))).flatMap((m) =>
      m ? [[m.id, { name: m.displayName, phone: m.phone, kind: m.kind }] as const] : []
    )
  );
  return json(
    {
      items: items.map((p) => ({
        ...p,
        online: isOnline(p),
        owner: people.get(p.ownerId ?? '') ?? null,
        ar: arabicTexts(p, PROPERTY_TEXTS)
      })),
      total: items.length
    },
    { headers }
  );
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readProperty(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const input = parsed.value;
  if (!input.title || !input.price) {
    return json({ error: 'Title and a positive price are required.' }, { status: 400 });
  }
  if ((input.status ?? 'active') === 'active' && !input.permitNo) return json({ error: PERMIT_MISSING }, { status: 400 });
  const purpose = input.purpose ?? 'buy';
  const property = await createProperty({
    ...input,
    purpose,
    category: input.category ?? 'house',
    pricePeriod: purpose === 'buy' ? 'total' : input.pricePeriod === 'month' ? 'month' : 'year',
    city: input.city || 'Dubai',
    currency: 'AED'
  } as CreatePropertyInput);
  return json({ property }, { status: 201 });
};
