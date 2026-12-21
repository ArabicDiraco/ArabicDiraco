import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { bank, BankError, currentCustomer } from '$lib/server/bank';
import type { BankMember } from '$lib/bank';

/** Team of a business account: the people who may use it and their roles, and when a payment needs a second person. */
export const load: PageServerLoad = async ({ parent, locals }) => {
  const { overview, membership } = await parent();
  const none = { members: [] as BankMember[], threshold: null as string | null };
  if (!locals.user || overview?.customer.status !== 'active' || membership?.type !== 'business') return none;
  const u = locals.user, r = overview.customer.reference;
  const [members, customer] = await Promise.all([bank.members(u, r).catch(() => [] as BankMember[]), bank.customer(u, r).catch(() => null)]);
  return { members, threshold: customer?.dualApprovalThreshold ?? null };
};

async function run<T>(locals: App.Locals, cookies: import('@sveltejs/kit').Cookies, values: Record<string, string>, fn: (u: NonNullable<App.Locals['user']>, ref: string) => Promise<T>) {
  if (!locals.user) return fail(401, { message: 'Sign in first.', values });
  try {
    const m = await currentCustomer(locals.user, cookies);
    if (!m) return fail(400, { message: 'Open your Diraco account first.', values });
    return await fn(locals.user, m.reference);
  } catch (e) {
    if (e instanceof BankError) return fail(e.status >= 500 ? 503 : e.status === 403 ? 403 : 400, { message: e.message, fields: e.fields, values });
    throw e;
  }
}

const form = async (request: Request) => Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));

export const actions: Actions = {
  add: async ({ request, locals, cookies }) => {
    const v = await form(request);
    return run(locals, cookies, v, async (u, r) => {
      const m = await bank.addMember(u, r, (v.email ?? '').trim(), v.role ?? 'viewer');
      return { done: `${m.name || m.email} is added as ${m.role}.` };
    });
  },
  role: async ({ request, locals, cookies }) => {
    const v = await form(request);
    return run(locals, cookies, v, async (u, r) => {
      const m = await bank.updateMember(u, r, v.id ?? '', v.role ?? 'viewer');
      return { done: `${m.name || m.email} is now ${m.role}.` };
    });
  },
  remove: async ({ request, locals, cookies }) => {
    const v = await form(request);
    return run(locals, cookies, v, async (u, r) => {
      await bank.removeMember(u, r, v.id ?? '');
      return { done: `${v.name || 'The person'} no longer has access.` };
    });
  },
  threshold: async ({ request, locals, cookies }) => {
    const v = await form(request);
    const t = (v.threshold ?? '').trim().replace(',', '.');
    return run(locals, cookies, v, async (u, r) => {
      await bank.updateProfile(u, r, { dualApprovalThreshold: v.mode === 'off' ? '' : t });
      return { done: v.mode === 'off' || !t ? 'Second approval is switched off.' : `Payments from ${t} AED need a second person.` };
    });
  }
};
