import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createLead, getPropertyByIdOrSlug, getUserFavorites, listProperties } from '$lib/server/homenetStore';

export const load: PageServerLoad = async ({ params, locals }) => {
  const property = await getPropertyByIdOrSlug(params.id);
  if (!property) {
    throw error(404, { message: 'Property not found', code: 'NOT_FOUND' } as any);
  }
  const [similarAll, favorites] = await Promise.all([
    listProperties({ purpose: property.purpose, status: 'active' }),
    locals.user ? getUserFavorites(locals.user.id).catch(() => [] as string[]) : Promise.resolve([] as string[])
  ]);
  const similar = similarAll.filter((p) => p.id !== property.id).slice(0, 3);
  return {
    property,
    similar,
    isFavorite: favorites.includes(property.id)
  };
};

export const actions: Actions = {
  inquire: async ({ params, request }) => {
    const property = await getPropertyByIdOrSlug(params.id);
    if (!property) {
      return fail(404, {
        error: 'Property not found.',
        values: { name: '', email: '', phone: '', preferredDate: null as string | null, message: '' }
      });
    }

    const fd = await request.formData();
    const name = String(fd.get('name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const preferredDate = String(fd.get('preferredDate') ?? '').trim() || null;
    const message = String(fd.get('message') ?? '').trim();

    if (!name || !email || !email.includes('@')) {
      return fail(400, {
        error: 'Please enter your name and a valid email address.',
        values: { name, email, phone, preferredDate, message }
      });
    }

    const lead = await createLead({
      propertyId: property.id,
      propertyTitle: property.title,
      agentId: property.agentId,
      name,
      email,
      phone,
      preferredDate,
      message: message || `Interested in ${property.title}`
    });

    if (!lead) {
      return fail(503, {
        error: 'Your request could not be saved, so we did not get it. Please try again in a few minutes.',
        values: { name, email, phone, preferredDate, message }
      });
    }
    return { sent: true, leadId: lead.id };
  }
};
