import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createProperty, listAgents, type PropertyCategory, type PropertyPurpose } from '$lib/server/homenetStore';

export const load: PageServerLoad = async ({ locals }) => {
  const agents = locals.user ? await listAgents() : [];
  return { agents };
};

const CATEGORIES: PropertyCategory[] = ['house', 'apartment', 'villa', 'office', 'plot'];

export const actions: Actions = {
  create: async ({ locals, request }) => {
    if (!locals.user) {
      return fail(401, { error: 'You must be signed in to list a property on HomeNet.' });
    }
    const fd = await request.formData();
    const title = String(fd.get('title') ?? '').trim();
    const purpose: PropertyPurpose = fd.get('purpose') === 'rent' ? 'rent' : 'buy';
    const rawCat = String(fd.get('category') ?? 'house') as PropertyCategory;
    const category: PropertyCategory = CATEGORIES.includes(rawCat) ? rawCat : 'house';
    const price = Number(fd.get('price'));
    const city = 'Dubai';
    const neighborhood = String(fd.get('neighborhood') ?? '').trim();
    const address = String(fd.get('address') ?? '').trim();
    const bedrooms = Number(fd.get('bedrooms') ?? 0);
    const bathrooms = Number(fd.get('bathrooms') ?? 0);
    const kitchens = Number(fd.get('kitchens') ?? 1);
    const areaSqft = Number(fd.get('areaSqft') ?? 0);
    const description = String(fd.get('description') ?? '').trim();
    const image = String(fd.get('image') ?? '').trim();
    const amenitiesRaw = String(fd.get('amenities') ?? '');
    const agentId = String(fd.get('agentId') ?? '').trim() || undefined;

    if (!title || !Number.isFinite(price) || price <= 0) {
      return fail(400, { error: 'Please fill in the property title and a valid AED price.' });
    }

    const amenities = amenitiesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const created = await createProperty({
      title,
      purpose,
      category,
      price,
      currency: 'AED',
      city,
      neighborhood,
      address,
      bedrooms,
      bathrooms,
      kitchens,
      areaSqft,
      description,
      amenities,
      images: image ? [image] : undefined,
      agentId
    });

    throw redirect(303, `/homenet/${created.slug}`);
  }
};
