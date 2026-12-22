import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBody, readProperty } from '$lib/server/adminInput';
import { createProperty, listProperties, type CreatePropertyInput } from '$lib/server/homenetStore';
import { arabicTexts, PROPERTY_TEXTS } from '$lib/server/localize';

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
  return json(
    {
      items: locals.admin ? items.map((p) => ({ ...p, ar: arabicTexts(p, PROPERTY_TEXTS) })) : items,
      total: items.length
    },
    { headers: { 'cache-control': 'no-store' } }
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
