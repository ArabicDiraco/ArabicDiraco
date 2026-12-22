import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { localizeHref, translate } from '$lib/i18n';
import { getPublicProfile, setBlocked } from '$lib/server/accountStore';
import { listAgents, listProperties } from '$lib/server/homenetStore';
import { localizeProperty } from '$lib/server/localize';
import { blockedBy, optionalProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals, params }) => {
  const [seller, listings, me] = await Promise.all([
    getPublicProfile(params.id),
    listProperties({ ownerId: params.id }),
    optionalProfile(locals)
  ]);
  // Buyers have no public page.
  if (!seller || (seller.kind === 'buyer' && listings.length === 0)) error(404, translate(locals.lang, 'Seller not found'));
  if (seller.kind === 'agent') {
    const agent = (await listAgents()).find((a) => a.profileId === seller.id);
    if (agent) redirect(307, localizeHref(locals.lang, `/agents/${agent.id}`));
  }
  const blocked = (await blockedBy(me)).has(seller.id);
  return {
    seller,
    blocked,
    isMe: me?.id === seller.id,
    listings: blocked ? [] : listings.map((p) => localizeProperty(p, locals.lang))
  };
};

const change = (blocked: boolean): Actions[string] => async ({ locals, params }) => {
  const me = await optionalProfile(locals);
  if (!me) return fail(401);
  if (await getPublicProfile(params.id!)) await setBlocked(me.id, params.id!, blocked);
};

export const actions: Actions = { block: change(true), unblock: change(false) };
