import type { LayoutServerLoad } from './$types';
import { apiFor, guard } from '$lib/server/load';
import type { OpsSummary } from '$lib/types';

/** The API decides who may see operations (banking.* permissions); without them this answers 403. */
export const load: LayoutServerLoad = async (event) => ({
  summary: await guard(event, apiFor(event).get<OpsSummary>('/api/v1/banking/ops/summary'))
});
