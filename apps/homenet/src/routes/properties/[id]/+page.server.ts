import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createLeadRemote, getProperties, getPropertyById } from '$lib/server/homenetApi';
import { CITY, findArea, PERIOD } from '$lib/server/dubaiMarket';
import { getPublicProfile, sendProblem, startConversation } from '$lib/server/accountStore';
import { blockedBy, optionalProfile, requireProfile } from '$lib/server/session';
import { getUserFavorites, type HomeNetProperty } from '$lib/server/homenetStore';
import { localizeHref, translate } from '$lib/i18n';
import { localizeAgent, localizeProperty } from '$lib/server/localize';

/** Who answers for a listing: its verified advisor, or else the member who placed it. */
function contactOf(property: HomeNetProperty) {
  const advisor = property.agent?.verified ? property.agent : null;
  return { advisor, memberId: advisor ? (advisor.profileId ?? null) : (property.ownerId ?? null) };
}

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
  const property = await getPropertyById(fetch, params.id);
  if (!property) {
    throw error(404, translate(locals.lang, 'Property not found'));
  }
  const { advisor, memberId } = contactOf(property);
  const me = await optionalProfile(locals);
  const [all, favorites, seller, blocked] = await Promise.all([
    getProperties(fetch, { purpose: property.purpose, status: 'active' }),
    locals.user ? getUserFavorites(locals.user.id) : ([] as string[]),
    !advisor && property.ownerId ? getPublicProfile(property.ownerId) : null,
    blockedBy(me)
  ]);
  const similar = all.filter((p) => p.id !== property.id && !(p.ownerId && blocked.has(p.ownerId))).slice(0, 3);
  // The figures are about apartments only, so other homes do not show them.
  const area = property.category === 'apartment' ? findArea(property.neighborhood) : null;
  return {
    market: area && {
      name: locals.lang === 'ar' ? area.ar : area.en,
      price: area.price,
      rent: area.rent,
      net: area.net,
      sales: area.sales,
      city: { price: CITY.price, rent: CITY.rent, net: CITY.net },
      until: PERIOD.to
    },
    property: { ...localizeProperty(property, locals.lang), agent: advisor && localizeAgent(advisor, locals.lang) },
    seller,
    canChat: memberId !== null && memberId !== me?.id,
    isOwner: !!me && property.ownerId === me.id,
    similar: similar.map((p) => localizeProperty(p, locals.lang)),
    isFavorite: favorites.includes(property.id)
  };
};

export const actions = {
  chat: async ({ fetch, locals, params, request }) => {
    const me = await requireProfile(locals);
    const property = await getPropertyById(fetch, params.id);
    const memberId = property && contactOf(property).memberId;
    if (!property || !memberId) return fail(404, { chatError: translate(locals.lang, 'Property not found.') });
    const text = String((await request.formData()).get('body') ?? '');
    const result = await startConversation(me.id, property, memberId, text);
    if (!result.ok) return fail(400, { chatError: translate(locals.lang, sendProblem(result.reason)) });
    redirect(303, localizeHref(locals.lang, `/account/messages/${result.conversationId}`));
  },
  inquire: async ({ fetch, locals, params, request }) => {
    const property = await getPropertyById(fetch, params.id);
    if (!property) {
      return fail(404, {
        error: translate(locals.lang, 'Property not found.'),
        values: { name: '', email: '', phone: '', preferredDate: '', message: '' }
      });
    }

    const fd = await request.formData();
    const name = String(fd.get('name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const phone = String(fd.get('phone') ?? '').trim();
    const preferredDate = String(fd.get('preferredDate') ?? '').trim();
    const message = String(fd.get('message') ?? '').trim();

    if (!name || !email || !email.includes('@')) {
      return fail(400, {
        error: translate(locals.lang, 'Please enter your name and a valid email address.'),
        values: { name, email, phone, preferredDate, message }
      });
    }

    try {
      const lead = await createLeadRemote(fetch, {
        propertyId: property.id,
        propertyTitle: property.title,
        agentId: property.agentId,
        name,
        email,
        phone,
        preferredDate: preferredDate || null,
        message: message || `Interested in ${property.title}`
      });
      return { sent: true, leadId: lead.id };
    } catch (e) {
      return fail(502, {
        error: translate(locals.lang, 'Unable to send viewing request right now.'),
        values: { name, email, phone, preferredDate, message }
      });
    }
  }
};
