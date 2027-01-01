import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getPublicProfile, sendProblem, startConversation } from '$lib/server/accountStore';
import { chatPartner, contactOf } from '$lib/server/contact';
import { CITY, findArea, PERIOD } from '$lib/server/dubaiMarket';
import { getPropertyFor, getUserFavorites, isOnline, listProperties } from '$lib/server/homenetStore';
import { localizeAgent, localizeProperty } from '$lib/server/localize';
import { qrRows } from '$lib/server/qr';
import { readRequest, sendRequest } from '$lib/server/requests';
import { blockedBy, optionalProfile, requireProfile } from '$lib/server/session';
import { localizeHref, translate } from '$lib/i18n';
import { listingState } from '$lib/types';

export const load: PageServerLoad = async ({ locals, params }) => {
  const me = await optionalProfile(locals);
  const property = await getPropertyFor(params.id, me?.id);
  if (!property) error(404, translate(locals.lang, 'Property not found'));
  const { advisor, memberId } = contactOf(property);
  const online = isOnline(property);
  const isOwner = !!me && property.ownerId === me.id;
  const isAdvisor = !!me && !isOwner && memberId === me.id;
  const partner = chatPartner(property, me?.id);
  const [all, favorites, seller, owner, blocked] = await Promise.all([
    listProperties({ purpose: property.purpose, status: 'active' }),
    locals.user ? getUserFavorites(locals.user.id) : ([] as string[]),
    !advisor && property.ownerId ? getPublicProfile(property.ownerId) : null,
    isAdvisor && partner ? getPublicProfile(partner) : null,
    blockedBy(me)
  ]);
  // First homes in the same area, then of the same kind.
  const near = (p: (typeof all)[number]) =>
    (property.neighborhood && p.neighborhood === property.neighborhood ? 2 : 0) + (p.category === property.category ? 1 : 0);
  const similar = all
    .filter((p) => p.id !== property.id && !(p.ownerId && blocked.has(p.ownerId)))
    .sort((a, b) => near(b) - near(a))
    .slice(0, 3);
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
    permitCode: property.permitUrl ? qrRows(property.permitUrl) : null,
    seller,
    online,
    /** For its owner and advisor, who also see a home that is not online. */
    ownState: isOwner || isAdvisor ? listingState(property) : null,
    canChat: partner !== null,
    /** For the advisor: whose home it is. */
    ownerName: owner?.displayName ?? null,
    isOwner,
    similar: similar.map((p) => localizeProperty(p, locals.lang)),
    isFavorite: favorites.includes(property.id)
  };
};

export const actions: Actions = {
  chat: async ({ locals, params, request }) => {
    const me = await requireProfile(locals);
    const property = await getPropertyFor(params.id, me.id);
    const partner = property && chatPartner(property, me.id);
    if (!property || !partner) return fail(404, { chatError: translate(locals.lang, 'Property not found.') });
    const text = String((await request.formData()).get('body') ?? '');
    const result = await startConversation(me.id, property, partner, text);
    if (!result.ok) return fail(400, { chatError: translate(locals.lang, sendProblem(result.reason)) });
    redirect(303, localizeHref(locals.lang, `/account/messages/${result.conversationId}`));
  },
  inquire: async (event) => {
    const { locals, params, request } = event;
    const values = readRequest(Object.fromEntries(await request.formData()));
    const sent = await sendRequest(event, values, { propertyId: params.id });
    if (sent.error !== undefined) return fail(sent.status, { error: translate(locals.lang, sent.error), values });
    return { sent: true };
  }
};
