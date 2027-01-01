import { renderSVG } from 'uqr';
import type { PageServerLoad } from './$types';
import { memberLines } from '$lib/server/memberLines';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (!locals.user) return { sims: [] };
  setHeaders({ 'cache-control': 'private, no-store' });
  const sims = (await memberLines(locals.user)).filter((s) => s.status === 'assigned' || s.status === 'pending');
  return {
    sims: sims
      .map((s) => ({
        id: s.id,
        iccid: s.iccid,
        name: s.planName ?? 'Telebey 5G',
        waiting: s.status === 'pending',
        place: s.place,
        company: s.payer?.name ?? '',
        code: s.activationCode,
        qr: s.activationCode ? renderSVG(s.activationCode, { border: 2 }) : ''
      }))
  };
};
