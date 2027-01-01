import type { PageServerLoad } from './$types';
import { listLeadsFor } from '$lib/server/homenetStore';
import { requireProfile } from '$lib/server/session';

export const load: PageServerLoad = async ({ locals }) => {
  const leads = await listLeadsFor((await requireProfile(locals)).id);
  return {
    requests: leads.map(({ id, propertyId, propertyTitle, name, email, phone, message, preferredDate, createdAt }) => ({
      id,
      propertyId,
      propertyTitle,
      name,
      email,
      phone,
      message,
      preferredDate,
      createdAt
    }))
  };
};
