import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createProperty, listProperties, type PropertyCategory, type PropertyPurpose, type PropertyStatus } from '$lib/server/homenetStore';

const CATEGORIES: PropertyCategory[] = ['house', 'apartment', 'villa', 'office', 'plot'];
const STATUSES: PropertyStatus[] = ['active', 'pending', 'sold', 'rented'];

export const GET: RequestHandler = async ({ url }) => {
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
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const title = String(body.title ?? '').trim();
  const city = String(body.city ?? '').trim();
  const price = Number(body.price);
  if (!title || !city || !Number.isFinite(price) || price <= 0) {
    return json({ error: 'Title, city, and a positive price are required.' }, { status: 400 });
  }
  const purpose: PropertyPurpose = body.purpose === 'rent' ? 'rent' : 'buy';
  const category: PropertyCategory = CATEGORIES.includes(body.category) ? body.category : 'house';
  const status: PropertyStatus = STATUSES.includes(body.status) ? body.status : 'active';

  const property = await createProperty({
    title,
    purpose,
    category,
    price,
    currency: typeof body.currency === 'string' ? body.currency : 'USD',
    pricePeriod: body.pricePeriod === 'month' || body.pricePeriod === 'year' ? body.pricePeriod : purpose === 'rent' ? 'month' : 'total',
    city,
    neighborhood: typeof body.neighborhood === 'string' ? body.neighborhood : '',
    address: typeof body.address === 'string' ? body.address : '',
    bedrooms: Number(body.bedrooms ?? 0),
    bathrooms: Number(body.bathrooms ?? 0),
    kitchens: Number(body.kitchens ?? 1),
    areaSqft: Number(body.areaSqft ?? 0),
    yearBuilt: body.yearBuilt ? Number(body.yearBuilt) : null,
    featured: Boolean(body.featured),
    status,
    description: typeof body.description === 'string' ? body.description : '',
    amenities: Array.isArray(body.amenities) ? body.amenities.map(String) : [],
    images: Array.isArray(body.images) ? body.images.map(String) : [],
    agentId: typeof body.agentId === 'string' ? body.agentId : undefined
  });

  return json({ property }, { status: 201 });
};
