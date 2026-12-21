import { fail } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import type { Actions, PageServerLoad } from './$types';
import { BankError, currentCustomer } from '$lib/server/bank';
import { diroUrl } from '$lib/server/diro';
import { diroAccount } from '$lib/server/diroAccount';
import { DIRO_EVENTS, toMinor, type DiroApiKey, type DiroDelivery, type DiroEndpoint, type DiroMode, type DiroOverview, type DiroPage,
  type DiroPayment, type DiroRequest, type DiroSettlement } from '$lib/diro';

/**
 * Online payments (DIRO): what customers paid through Mollie and Stripe (iDEAL, Wero, Bancontact, cards, wallets), with
 * refunds, payment links and requests, and the developer side (API keys, webhooks). Tabs: overview, payments, links,
 * developers. `?mode=live` only works once DIRO's live mode is approved; the backend refuses it until then.
 */
const TABS = ['overview', 'payments', 'links', 'developers'] as const;
type Tab = (typeof TABS)[number];
const ADMINS = ['owner', 'admin'];

const qr = (url: string) => QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#121417', light: '#ffffff' } });
const modeOf = (v: string | null): DiroMode => (v === 'live' ? 'live' : 'test');

export const load: PageServerLoad = async ({ parent, locals, url }) => {
  const { membership } = await parent();
  const tab: Tab = (TABS as readonly string[]).includes(url.searchParams.get('tab') ?? '') ? (url.searchParams.get('tab') as Tab) : 'overview';
  const mode = modeOf(url.searchParams.get('mode'));
  const out = {
    tab, mode, error: null as string | null, liveRefused: false,
    overview: null as DiroOverview | null, payments: null as DiroPage<DiroPayment> | null, payment: null as DiroPayment | null,
    status: url.searchParams.get('status') ?? '', search: url.searchParams.get('q') ?? '',
    requests: [] as DiroRequest[], payLink: null as DiroRequest | null, shown: null as DiroRequest | null, qrSvg: null as string | null, settlements: [] as DiroSettlement[],
    keys: [] as DiroApiKey[], endpoints: [] as DiroEndpoint[], deliveries: null as DiroPage<DiroDelivery> | null,
    isAdmin: ADMINS.includes(membership?.role ?? ''), events: [...DIRO_EVENTS], diroUrl: diroUrl()
  };
  if (!locals.user || !membership || membership.status !== 'active') return out;
  const u = locals.user, r = membership.reference;
  try {
    if (tab === 'overview') {
      [out.overview, out.settlements] = await Promise.all([diroAccount.overview(u, r, mode), diroAccount.settlements(u, r)]);
    } else if (tab === 'payments') {
      const pageNo = Math.max(1, Number(url.searchParams.get('page')) || 1);
      out.payments = await diroAccount.payments(u, r, mode, { status: out.status || undefined, search: out.search || undefined, page: pageNo });
      const id = url.searchParams.get('payment');
      if (id) out.payment = await diroAccount.payment(u, r, mode, id);
    } else if (tab === 'links') {
      const [all, mine] = await Promise.all([diroAccount.requests(u, r), diroAccount.payLink(u, r, mode)]);
      out.requests = all.filter((x) => x.mode === mode);
      out.payLink = mine.payLink;
      out.shown = out.requests.find((x) => x.id === url.searchParams.get('show')) ?? null;
      if (out.shown) out.qrSvg = await qr(out.shown.payUrl);
    } else if (out.isAdmin) {
      [out.keys, out.endpoints, out.deliveries] = await Promise.all([diroAccount.keys(u, r), diroAccount.webhooks(u, r), diroAccount.deliveries(u, r)]);
    }
  } catch (e) {
    if (e instanceof BankError) {
      out.liveRefused = e.code === 'LIVE_NOT_APPROVED';
      out.error = e.message;
    } else throw e;
  }
  return out;
};

/** Runs an action against the chosen account and turns backend errors into form errors. */
async function run<T>(locals: App.Locals, cookies: import('@sveltejs/kit').Cookies, fn: (u: NonNullable<App.Locals['user']>, ref: string) => Promise<T>) {
  if (!locals.user) return fail(401, { message: 'Sign in first.' });
  try {
    const m = await currentCustomer(locals.user, cookies);
    if (!m) return fail(400, { message: 'Open your Diraco account first.' });
    return await fn(locals.user, m.reference);
  } catch (e) {
    if (e instanceof BankError) return fail(e.status >= 500 ? 503 : e.status === 403 ? 403 : 400, { message: e.message, fields: e.fields });
    throw e;
  }
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export const actions: Actions = {
  refund: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const text = str(f, 'amount');
    const amount = text ? toMinor(text) : undefined;
    if (amount === null) return fail(400, { message: 'Enter the amount to refund, like 12.50, or leave it empty for all of it.' });
    // One key per form: a double click or a retried request makes one refund, not two.
    const idem = str(f, 'idem') || randomUUID();
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.refund(u, r, modeOf(str(f, 'mode')), str(f, 'id'), amount, str(f, 'reason') || undefined, idem);
      return { done: x.status === 'succeeded' ? 'Refunded.' : 'Refund sent to the provider. It shows as refunded once the provider confirms it.' };
    });
  },
  cancel: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => {
      const p = await diroAccount.cancel(u, r, modeOf(str(f, 'mode')), str(f, 'id'));
      return { done: p.status === 'cancelled' ? 'Payment cancelled.' : 'The provider will confirm the cancellation.' };
    });
  },
  link: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const text = str(f, 'amount');
    const amount = text ? toMinor(text) : undefined;
    if (amount === null) return fail(400, { message: 'Enter an amount like 12.50, or leave it empty to let the payer choose.' });
    const days = Number(str(f, 'expiresInDays'));
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.createLink(u, r, modeOf(str(f, 'mode')), {
        amount, currency: str(f, 'currency') || 'EUR', title: str(f, 'title'), description: str(f, 'description') || undefined,
        reusable: f.get('reusable') === 'on', expiresInDays: days > 0 ? days : undefined
      });
      return { done: 'Link made.', show: x.id };
    });
  },
  request: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const amount = toMinor(str(f, 'amount'));
    if (!amount) return fail(400, { message: 'Enter the amount to ask for, like 12.50.' });
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.createRequest(u, r, modeOf(str(f, 'mode')), {
        amount, currency: str(f, 'currency') || 'EUR', description: str(f, 'description'), payer: str(f, 'payer'), expiresInDays: 14
      });
      return { done: `Request sent to ${x.payerEmail ?? str(f, 'payer')}.`, show: x.id };
    });
  },
  payLink: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const renew = f.get('renew') === '1';
    return run(locals, cookies, async (u, r) => {
      await diroAccount.newPayLink(u, r, modeOf(str(f, 'mode')));
      return { done: renew ? 'Your pay link has a new address. The old one no longer works.' : 'Your pay link is ready.' };
    });
  },
  cancelRequest: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => (await diroAccount.cancelRequest(u, r, str(f, 'id')), { done: 'Cancelled.' }));
  },
  createKey: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.createKey(u, r, { name: str(f, 'name') || 'API key', mode: modeOf(str(f, 'mode')), kind: str(f, 'kind') === 'publishable' ? 'publishable' : 'secret' });
      return { done: 'Key made. Copy it now: it is not shown again.', secret: x.secret };
    });
  },
  rotateKey: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.rotateKey(u, r, str(f, 'id'), 24);
      return { done: 'New key made. The old one keeps working for 24 hours. Copy the new one now.', secret: x.secret };
    });
  },
  revokeKey: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => (await diroAccount.revokeKey(u, r, str(f, 'id')), { done: 'Key revoked.' }));
  },
  createWebhook: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    const events = f.getAll('events').map(String);
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.createWebhook(u, r, modeOf(str(f, 'mode')), { url: str(f, 'url'), events, description: str(f, 'description') || undefined });
      return { done: 'Endpoint added. Copy its signing secret now: it is not shown again.', secret: x.secret };
    });
  },
  rotateWebhook: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => {
      const x = await diroAccount.rotateWebhook(u, r, str(f, 'id'));
      return { done: 'New signing secret. Copy it now and update your server.', secret: x.secret };
    });
  },
  deleteWebhook: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => (await diroAccount.deleteWebhook(u, r, str(f, 'id')), { done: 'Endpoint removed.' }));
  },
  testWebhook: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => (await diroAccount.testWebhook(u, r, str(f, 'id')), { done: 'Test event queued. It shows under deliveries.' }));
  },
  retryDelivery: async ({ request, locals, cookies }) => {
    const f = await request.formData();
    return run(locals, cookies, async (u, r) => (await diroAccount.retryDelivery(u, r, str(f, 'id')), { done: 'Delivery queued again.' }));
  }
};
