import type { Actions, PageServerLoad } from './$types';
import { AREAS, CITY } from '$lib/server/dubaiMarket';
import { createLead, getUserFavorites, listAgents, listProperties } from '$lib/server/homenetStore';
import { takeMessage } from '$lib/server/inbox';

export const load: PageServerLoad = async ({ locals, url }) => {
  const [properties, agents, favoriteIds] = await Promise.all([
    listProperties({ status: 'active' }),
    listAgents(),
    locals.user ? getUserFavorites(locals.user.id).catch(() => []) : []
  ]);

  return {
    properties,
    agents,
    favoriteIds,
    market: {
      city: CITY,
      areas: [...AREAS].sort((a, b) => b.sales - a.sales).slice(0, 6).map(({ en, price, net, sales }) => ({ name: en, price, net, sales })),
      names: AREAS.map((a) => a.en).sort()
    },
    initialFilter: {
      purpose: url.searchParams.get('purpose') || 'all',
      category: url.searchParams.get('category') || 'all',
      city: url.searchParams.get('city') || 'all',
      q: url.searchParams.get('q') || ''
    }
  };
};

export const actions: Actions = {
  request: (event) =>
    takeMessage(event, 'homenet-wish', {
      details: ['wish', 'type', 'area', 'budget', 'bedrooms'],
      messageRequired: false,
      keep: async ({ details, message, ...person }) => {
        const lead = await createLead({
          ...person,
          propertyTitle: `Looking for a home: ${details.wish ?? 'buy'}`,
          message: [...Object.entries(details).map(([field, value]) => `${field}: ${value}`), message].filter(Boolean).join('\n')
        });
        return lead?.id ?? null;
      }
    })
};
