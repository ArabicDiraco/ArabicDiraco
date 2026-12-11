import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { formNumber, practiceAccess, practiceFailure } from '$lib/server/invest/practice';

/** The signed-in visitor's own practice account: simulated money only, read from and changed through the DIRACO API. */
export const load: PageServerLoad = async ({ locals, depends, setHeaders }) => {
  depends('invest:account');
  setHeaders({ 'cache-control': 'private, no-store' });
  const { access, portfolio } = await practiceAccess(locals);
  if (access.state !== 'ready' || !portfolio) {
    return {
      access,
      portfolio: null,
      openOrders: [],
      recentOrders: [],
      activity: [],
      cashKey: null
    };
  }

  const api = locals.arabicdiraco.brokerage;
  const [open, recent, activity] = await Promise.all([
    api.orders({ status: 'open', pageSize: 50 }),
    api.orders({ status: 'closed', pageSize: 10 }),
    api.activity(1, 30)
  ]).catch(() => [null, null, null] as const);

  return {
    access,
    portfolio,
    openOrders: open?.items ?? [],
    recentOrders: recent?.items ?? [],
    activity: activity?.items ?? [],
    listsMissing: !open || !recent || !activity,
    // One key per shown form: sending the same deposit twice (double click, retry) is counted once by the API.
    cashKey: crypto.randomUUID()
  };
};

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[A-Za-z0-9_-]{8,64}$/;

function signedOut(action: string) {
  return fail(401, {
    action,
    message: 'Please sign in again.',
    fields: {} as Record<string, string>
  });
}

async function moveCash(locals: App.Locals, request: Request, action: 'deposit' | 'withdraw') {
  if (!locals.accessToken) return signedOut(action);
  const form = await request.formData();
  const amount = formNumber(form.get('amount'));
  const key = String(form.get('key') ?? '');
  if (!amount)
    return fail(400, {
      action,
      message: 'Enter an amount above zero.',
      fields: { amount: 'Enter an amount above zero.' }
    });
  if (!KEY.test(key))
    return fail(400, {
      action,
      message: 'Reload the page and try again.',
      fields: {}
    });
  try {
    const api = locals.arabicdiraco.brokerage;
    if (action === 'deposit') await api.deposit(amount, `web-dep-${key}`);
    else await api.withdraw(amount, `web-wd-${key}`);
    return { action, done: true, amount };
  } catch (err) {
    const f = practiceFailure(err);
    return fail(f.status, { action, message: f.message, fields: f.fields });
  }
}

export const actions: Actions = {
  open: async ({ locals }) => {
    if (!locals.accessToken) return signedOut('open');
    try {
      await locals.arabicdiraco.brokerage.open();
      return { action: 'open', done: true };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, {
        action: 'open',
        message: f.message,
        fields: f.fields
      });
    }
  },
  deposit: ({ locals, request }) => moveCash(locals, request, 'deposit'),
  withdraw: ({ locals, request }) => moveCash(locals, request, 'withdraw'),
  cancel: async ({ locals, request }) => {
    if (!locals.accessToken) return signedOut('cancel');
    const id = String((await request.formData()).get('id') ?? '');
    if (!ORDER_ID.test(id))
      return fail(400, {
        action: 'cancel',
        message: 'This order was not found.',
        fields: {}
      });
    try {
      const order = await locals.arabicdiraco.brokerage.cancel(id);
      return { action: 'cancel', done: true, symbol: order.symbol };
    } catch (err) {
      const f = practiceFailure(err);
      return fail(f.status, {
        action: 'cancel',
        message: f.message,
        fields: f.fields
      });
    }
  }
};
