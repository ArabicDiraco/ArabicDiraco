import { PLAN_TONES, type TelebeyPlan } from '$lib/data/telebey';
import { listPlans } from '$lib/server/telebeyStore';

/** Active plans in the shape the website shows, cheapest first. */
export async function publicPlans(): Promise<TelebeyPlan[]> {
  const rows = await listPlans(false);
  return rows
    .filter((p) => p.kind === 'plan')
    .map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      price: Number((p.priceCents / 100).toFixed(2)),
      data: p.dataLabel,
      description: p.description,
      features: p.features,
      popular: p.popular,
      limitMb: p.dataLimitMb,
      days: p.validityDays,
      coverage: p.coverage,
      countries: p.countries
    }))
    .sort((a, b) => a.price - b.price)
    .map((p, i) => ({ ...p, tone: PLAN_TONES[i % PLAN_TONES.length] }));
}
