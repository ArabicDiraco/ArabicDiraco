import { fail } from '@sveltejs/kit';
import QRCode from 'qrcode';
import type { Actions, PageServerLoad } from './$types';
import { BankError } from '$lib/server/bank';
import { diroAdmin } from '$lib/server/diroAccount';
import { staffSignIn, staffSignOut, staffToken } from '$lib/server/staff';
import { toMinor } from '$lib/diro';

/**
 * DIRO operations, for staff with the banking payments permission: health, providers and methods on/off, all payments
 * with reconcile, disputes, provider events, webhook deliveries, API usage, audit and the ledger check. Every change
 * needs a fresh code from the staff member's authenticator app. Staff sign in here with their staff account (staff.ts),
 * not with the Pay session.
 */
const TABS = ['overview', 'providers', 'payments', 'operations', 'keys', 'ledger', 'security'] as const;
type Tab = (typeof TABS)[number];

export const load: PageServerLoad = async ({ cookies, url }) => {
  const staff = await staffToken(cookies);
  if (!staff) return { signedIn: false as const };
  const u = staff.token;
  const t = url.searchParams.get('tab') ?? '';
  const tab: Tab = (TABS as readonly string[]).includes(t) ? (t as Tab) : 'overview';
  const q = { status: url.searchParams.get('status') ?? '', provider: url.searchParams.get('provider') ?? '', mode: url.searchParams.get('mode') ?? '', search: url.searchParams.get('q') ?? '' };
  try {
    const mfa = await diroAdmin.mfa(u);
    const base = { signedIn: true as const, staff: staff.email, tab, q, mfaOn: mfa.enabled, forbidden: false, error: null as string | null };
    switch (tab) {
      case 'overview': {
        const [overview, health] = await Promise.all([diroAdmin.overview(u), diroAdmin.health(u)]);
        return { ...base, overview, health };
      }
      case 'providers':
        return { ...base, providers: await diroAdmin.providers(u) };
      case 'payments': {
        const id = url.searchParams.get('payment');
        const [payments, payment] = await Promise.all([
          diroAdmin.payments(u, { ...q, page: Math.max(1, Number(url.searchParams.get('page')) || 1) }),
          id ? diroAdmin.payment(u, id) : Promise.resolve(null)
        ]);
        return { ...base, payments, payment };
      }
      case 'operations': {
        const [disputes, events, deliveries] = await Promise.all([diroAdmin.disputes(u), diroAdmin.events(u, url.searchParams.get('outcome') ?? undefined),
          diroAdmin.deliveries(u, url.searchParams.get('delivery') ?? undefined)]);
        return { ...base, disputes, events, deliveries };
      }
      case 'keys': {
        const [keys, audit] = await Promise.all([diroAdmin.apiUsage(u), diroAdmin.audit(u)]);
        return { ...base, keys, audit };
      }
      case 'ledger':
        return { ...base, ledger: await diroAdmin.ledger(u) };
      default:
        return base;
    }
  } catch (e) {
    if (e instanceof BankError) return { signedIn: true as const, staff: staff.email, tab, q, mfaOn: false, forbidden: e.status === 403 || e.status === 401, error: e.message };
    throw e;
  }
};

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function act<T>(cookies: import('@sveltejs/kit').Cookies, fn: (token: string) => Promise<T>) {
  const staff = await staffToken(cookies);
  if (!staff) return fail(401, { message: 'Sign in again.' });
  try {
    return await fn(staff.token);
  } catch (e) {
    if (e instanceof BankError) return fail(e.status >= 500 ? 503 : e.status === 403 ? 403 : 400, { message: e.message });
    throw e;
  }
}

export const actions: Actions = {
  signin: async ({ request, cookies }) => {
    const f = await request.formData();
    try {
      await staffSignIn(cookies, str(f, 'email'), String(f.get('password') ?? ''));
      return { done: 'Signed in.' };
    } catch (e) {
      if (e instanceof BankError) return fail(e.status === 503 ? 503 : 400, { message: e.message, email: str(f, 'email') });
      throw e;
    }
  },
  signout: async ({ cookies }) => {
    staffSignOut(cookies);
    return { done: 'Signed out.' };
  },
  mfaSetup: async ({ cookies }) =>
    act(cookies, async (u) => {
      const s = await diroAdmin.mfaSetup(u);
      const qr = await QRCode.toString(s.otpAuthUri, { type: 'svg', margin: 1, color: { dark: '#121417', light: '#ffffff' } });
      return { setupSecret: s.secret, setupQr: qr };
    }),
  mfaConfirm: async ({ request, cookies }) => {
    const f = await request.formData();
    return act(cookies, async (u) => (await diroAdmin.mfaConfirm(u, str(f, 'code')), { done: 'Authenticator switched on. Changes now ask for a code from it.' }));
  },
  switch: async ({ request, cookies }) => {
    const f = await request.formData();
    return act(cookies, async (u) => {
      await diroAdmin.switch(u, { provider: str(f, 'provider'), mode: str(f, 'mode'), method: str(f, 'method') || null, enabled: str(f, 'enabled') === 'true' }, str(f, 'code'));
      return { done: `${str(f, 'method') || str(f, 'provider')} switched ${str(f, 'enabled') === 'true' ? 'on' : 'off'} (${str(f, 'mode')}).` };
    });
  },
  reconcile: async ({ request, cookies }) => {
    const f = await request.formData();
    return act(cookies, async (u) => {
      const p = await diroAdmin.reconcile(u, str(f, 'id'));
      return { done: `Read back from ${p.provider}: ${p.status}.` };
    });
  },
  retry: async ({ request, cookies }) => {
    const f = await request.formData();
    return act(cookies, async (u) => (await diroAdmin.retry(u, str(f, 'id'), str(f, 'code')), { done: 'Delivery queued again.' }));
  },
  settle: async ({ request, cookies }) => {
    const f = await request.formData();
    const amount = toMinor(str(f, 'amount'));
    if (!amount) return fail(400, { message: 'Enter the amount the provider paid out, like 1250.00.' });
    return act(cookies, async (u) => {
      await diroAdmin.settle(u, str(f, 'merchant'), { provider: str(f, 'provider'), providerSettlementId: str(f, 'providerSettlementId'), amount,
        currency: str(f, 'currency') || 'EUR', mode: str(f, 'mode') || 'test', settledAt: str(f, 'settledAt') || undefined }, str(f, 'code'));
      return { done: 'Payout recorded from the provider’s report.' };
    });
  }
};
