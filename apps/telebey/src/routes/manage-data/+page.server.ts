import { renderSVG } from 'uqr';
import type { PageServerLoad } from './$types';
import { memberLines } from '$lib/server/memberLines';
import { forEverybody, listPlans } from '$lib/server/telebeyStore';
import { supplier } from '$lib/server/supplier';
import { supplierCoverage, syncMinutes } from '$lib/server/sync';
import { usageHistory } from '$lib/server/usage';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (!locals.user) return { sims: [], plans: [], homenet: [], topups: [], history: [], everyMinutes: null, networks: {} };
  // eSIM codes are on this page.
  setHeaders({ 'cache-control': 'private, no-store' });
  const [sims, all, coverage] = await Promise.all([
    memberLines(locals.user),
    listPlans(true),
    supplierCoverage()
  ]);
  const onSale = all.filter((p) => p.isActive).map(forEverybody);
  return {
    sims: sims.map((s) => ({
      ...s,
      expired: !!s.expiresAt && Date.parse(s.expiresAt) < Date.now(),
      countries: all.find((p) => p.id === s.planId)?.countries ?? [],
      qr: s.activationCode ? renderSVG(s.activationCode, { border: 2 }) : ''
    })),
    plans: onSale.filter((p) => p.kind === 'plan'),
    homenet: onSale.filter((p) => p.kind === 'homenet'),
    topups: onSale.filter((p) => p.kind === 'topup'),
    history: await usageHistory(sims.map((s) => s.id)),
    everyMinutes: supplier() ? syncMinutes() : null,
    networks: Object.fromEntries(coverage.map((c) => [c.country, c.networks]))
  };
};
