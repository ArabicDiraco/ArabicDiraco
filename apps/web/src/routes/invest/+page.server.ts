import type { PageServerLoad } from './$types';
import { apiConfigured } from '$lib/server/api';
import { practiceInstruments } from '$lib/server/invest/practice';

export const load: PageServerLoad = async ({ locals, depends, setHeaders }) => {
  depends('invest:market');
  setHeaders({ 'cache-control': 'private, no-store' });
  const instruments = (await practiceInstruments(locals.arabicdiraco)).filter((i) => i.status !== 'delisted');
  return { instruments, signedIn: !!locals.user, onDevice: !apiConfigured() };
};
