import type { PageServerLoad } from './$types';
import { listPlans } from '$lib/server/telebeyStore';
import type { TelebeyPlan } from '$lib/data/telebey';

export const load: PageServerLoad = async () => {
  const rows = await listPlans(false);
  const plans: TelebeyPlan[] = rows.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    price: Number((p.priceCents / 100).toFixed(2)),
    data: p.dataLabel,
    description: p.description,
    features: p.features,
    popular: p.popular
  }));
  return { plans };
};
