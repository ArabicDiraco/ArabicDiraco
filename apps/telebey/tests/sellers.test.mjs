// Zetexa and Firsty side by side: who gets an order, and that a customer who paid gets one eSIM, whatever goes wrong at a supplier.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fakeFirsty } from './kit/firsty.mjs';
import { openSite, until } from './kit/site.mjs';
import { fakeZetexa } from './kit/zetexa.mjs';

const HERE = { 'x-geo-test': 'AE' };
const HOSTS = (zetexa, trial, firsty, firstyTrial) => ({
  'https://api.zetexa.com': zetexa.url, 'https://apistg.zetexa.com': trial.url, 'https://connect.firsty.app': firsty.url, 'https://connect.test.firsty.app': firstyTrial.url
});
let zetexa, trial, firsty, firstyTrial, site, dina;
before(async () => {
  [zetexa, trial, firsty, firstyTrial] = await Promise.all([fakeZetexa(1), fakeZetexa(2), fakeFirsty(), fakeFirsty()]);
  zetexa.wallet = 100_000;
  site = await openSite({
    speed: 60, hosts: HOSTS(zetexa, trial, firsty, firstyTrial),
    // Suppliers can only send reports to a site with an https address.
    env: { ZETEXA_CALLS_PER_MINUTE: '6000', PUBLIC_SITE_URL: 'https://telebey.test', ADMIN_LINK_SECRET: 'link-secret-for-the-tests-0123456789' }
  });
  for (const s of [zetexa, trial, firsty, firstyTrial]) s.now = () => site.now();
  dina = site.member('dina');
});
after(async () => {
  try { await site?.close(); } finally {
    for (const s of [zetexa, trial, firsty, firstyTrial]) s?.stop();
  }
});

const admin = async (method, path, body) => {
  const r = await site.fromAdmin(method, `/api/telebey/${path}`, { as: site.admin(), body });
  assert.ok(r.status < 300, `${method} ${path}: ${r.status} ${r.text}`);
  return r.json;
};
const overview = () => admin('GET', 'supplier');
const account = (state, id) => state.accounts.find((a) => a.id === id);
const order = async (planId, quantity = 1) => {
  const r = await site.ask('POST', '/api/telebey/orders', { as: dina, body: { items: [{ id: planId, quantity }], simType: 'esim' }, headers: HERE });
  assert.equal(r.status, 201, r.text);
  return r.json.order.id;
};
const pay = (id) => admin('PATCH', `orders/${id}`, { status: 'paid' });
const lines = async (orderId) => (await site.ask('GET', '/api/telebey/sims', { as: dina })).json.items.filter((s) => s.orderId === orderId);
const check = () => admin('POST', 'supplier', { action: 'sync' });
/** Pays for one eSIM and says who made it. */
const buyer = async (planId = 'plan-uae', quantity = 1) => {
  const before = [zetexa.orders.length, firsty.esims.length];
  const id = await order(planId, quantity);
  await pay(id);
  return { id, sims: await lines(id), zetexa: zetexa.orders.length - before[0], firsty: firsty.esims.length - before[1] };
};
const failed = (state, target = '') => state.log.filter((l) => !l.ok && !l.handled && (!target || l.target === target));
const row = (state, id) => state.plans.find((p) => p.id === id);
const listsRead = () => until(async () => (await overview()).accounts.every((a) => !a.connected || a.packages.count > 0));

test('what somebody paid for before a supplier was there comes as soon as one is', async () => {
  const id = await order('plan-uae');
  await pay(id);
  assert.equal((await lines(id)).length, 0);
  await admin('PUT', 'supplier/zetexa', { keys: zetexa.login, live: true, on: true });
  await until(async () => (await lines(id)).length === 1);
  assert.equal(zetexa.orders.length, 1);
});

test('Firsty is told where to send its reports, and nobody has to fill in a secret', async () => {
  const state = await admin('PUT', 'supplier/firsty', { keys: firsty.login, live: true, on: true });
  assert.deepEqual([account(state, 'firsty').connected, account(state, 'firsty').tellsMoney, state.name], [true, false, 'Zetexa and Firsty']);
  await until(() => firsty.endpoints.length === 1);
  await listsRead();
  assert.equal(firsty.endpoints[0].url, 'https://telebey.test/api/supplier/webhook');
  const after = await until(async () => { const a = account(await overview(), 'firsty'); return a.reports.ready && a; });
  assert.ok(!JSON.stringify(after).includes(firsty.endpoints[0].signingSecret));
  const { raw, headers } = firsty.report('package.usage', { iccid: '894450000000000000' });
  assert.equal((await site.ask('POST', '/api/supplier/webhook', { raw, headers })).status, 200);
  assert.equal((await site.ask('POST', '/api/supplier/webhook', { raw, headers: { ...headers, 'webhook-id': 'other' } })).status, 401);
  // Looking again changes nothing.
  await check();
  assert.equal(firsty.endpoints.length, 1);
});

test('the first in line gets the order, until it is known who is cheaper', async () => {
  assert.deepEqual(row(await overview(), 'plan-uae').sellers.map((c) => [c.supplier, c.code, c.costCents]), [['zetexa', 'z-uae-10', 650], ['firsty', 'FUAE10', null]]);
  let got = await buyer();
  assert.deepEqual([got.sims.length, got.zetexa, got.firsty], [1, 1, 0]);

  // Firsty doesn't say what its packages cost, so somebody fills it in.
  await admin('PATCH', 'plans/plan-uae', { supplierCosts: { firsty: 500 } });
  got = await buyer();
  assert.deepEqual([got.sims.length, got.zetexa, got.firsty], [1, 0, 1]);
  assert.equal(firsty.esims.at(-1).externalProfileId, `${got.id}:plan-uae:0`);

  // Always the first in line, if somebody wants that.
  await admin('POST', 'supplier', { action: 'choice', choice: 'order' });
  got = await buyer();
  assert.deepEqual([got.zetexa, got.firsty], [1, 0]);
  await admin('PUT', 'supplier/firsty', { first: true });
  got = await buyer();
  assert.deepEqual([got.zetexa, got.firsty], [0, 1]);
  await admin('PUT', 'supplier/zetexa', { first: true });
  await admin('POST', 'supplier', { action: 'choice', choice: 'cheapest' });
  // Three at once are three eSIMs.
  got = await buyer('plan-uae', 3);
  assert.deepEqual([got.sims.length, new Set(got.sims.map((s) => s.iccid)).size, got.firsty], [3, 3, 3]);
  // Never for more than the customer pays.
  await admin('PATCH', 'plans/plan-uae', { supplierCosts: { firsty: 1400 } });
  got = await buyer();
  assert.deepEqual([got.zetexa, got.firsty], [1, 0]);
  await admin('PATCH', 'plans/plan-uae', { supplierCosts: { firsty: 500 } });
});

test('the other one only gets the order after a clear no', async () => {
  // Firsty has no money left, so Zetexa makes it.
  firsty.broke = true;
  let got = await buyer();
  assert.deepEqual([got.sims.length, got.zetexa, got.firsty], [1, 1, 0]);
  assert.ok(account(await overview(), 'firsty').empty);
  firsty.broke = false;
  // Zetexa gives no answer, and nothing shows whether it was bought. Then Firsty mustn't buy it as well.
  await admin('PATCH', 'plans/plan-uae', { supplierCosts: { firsty: 900 } });
  zetexa.broken = 1;
  got = await buyer();
  assert.deepEqual([got.sims.length, got.zetexa, got.firsty], [0, 0, 0]);
  await site.ahead(0.1);
  await check();
  assert.equal((await lines(got.id)).length, 1);
  assert.deepEqual([failed(await overview(), got.id), zetexa.orders.at(-1).last_name], [[], got.id]);
});

test('Firsty repeats an old no for two days, and that doesn’t keep a customer waiting', async () => {
  await admin('PATCH', 'plans/plan-europe', { supplierCodes: { zetexa: '-' } });
  firsty.broke = true;
  const got = await buyer('plan-europe');
  assert.equal(got.sims.length, 0);
  assert.match(failed(await overview(), got.id)[0].message, /Firsty: Your balance is too low\. \(payment_required, HTTP 402\)/);
  await until(async () => (await admin('GET', 'security')).incidents.some((i) => /Firsty/.test(i.title) && i.level === 'high'));
  firsty.broke = false;
  await check();
  assert.equal((await lines(got.id)).length, 1);
  // Its numbers stay the same, so it can always be found again.
  assert.equal(firsty.esims.at(-1).externalProfileId, `${got.id}:plan-europe:0`);
});

test('an answer of Firsty that got lost buys nothing twice', async () => {
  for (const how of ['loseAnswer', 'hangUp']) {
    firsty[how] = 1;
    const got = await buyer('plan-europe');
    assert.deepEqual([got.sims.length, got.firsty], [1, 1], how);
  }
  assert.deepEqual(failed(await overview()), []);
});

test('a company that renews three lines gets data on all three', async () => {
  const omar = site.member('omar', { email: 'omar@palmtrading.ae' });
  const firm = await site.ask('POST', '/api/telebey/companies', { as: omar, body: { name: 'Palm Trading LLC', country: 'AE', registration: 'CN-1284739', tax: '100428374900003', address: 'Office 12, Bay Tower', city: 'Dubai' }, headers: HERE });
  assert.equal(firm.status, 201, firm.text);
  const at = `/api/telebey/companies/${firm.json.company.id}`;
  const plan = (await site.ask('GET', '/api/telebey/plans')).json.items.find((p) => p.id === 'plan-uae');
  const first = await site.ask('POST', `${at}/lines`, { as: omar, body: { action: 'order', rows: [{ planId: plan.id }, { planId: plan.id }, { planId: plan.id }], simType: 'esim', totalCents: 3 * plan.priceCents }, headers: HERE });
  assert.equal(first.status, 201, first.text);
  await pay(first.json.order.id);
  const sims = site.db().prepare('SELECT id, iccid, supplier FROM telebey_sims WHERE order_id = ?').all(first.json.order.id);
  assert.deepEqual(sims.map((s) => s.supplier), ['zetexa', 'zetexa', 'zetexa']);
  for (const s of sims) {
    zetexa.use(s.iccid, 100);
    const { raw, headers } = zetexa.report(s.iccid, 0);
    await site.ask('POST', '/api/supplier/webhook', { raw, headers });
  }
  await check();
  const again = await site.ask('POST', `${at}/lines`, { as: omar, body: { action: 'renew', simIds: sims.map((s) => s.id), planId: plan.id }, headers: HERE });
  assert.equal(again.status, 201, again.text);
  zetexa.topups.length = 0;
  await pay(again.json.order.id);
  assert.deepEqual(zetexa.topups.map(([iccid]) => iccid).sort(), sims.map((s) => s.iccid).sort());
});

test('a server that stops right after the payment still orders afterwards', async () => {
  const id = await order('plan-uae');
  await site.stop();
  site.db().prepare("UPDATE telebey_orders SET status = 'paid' WHERE id = ?").run(id);
  await site.start();
  await until(async () => (await lines(id)).length === 1);
  assert.equal((await site.ask('GET', '/api/telebey/orders', { as: dina })).json.items.find((o) => o.id === id).status, 'fulfilled');
  assert.deepEqual(failed(await overview(), id), []);
});

test('somebody can pick a package by hand', async () => {
  const find = (q, plan = 'plan-starter') => admin('GET', `supplier/plans?${new URLSearchParams({ supplier: 'zetexa', plan, q })}`);
  // The closest to the plan comes first, and it says what isn't the same.
  const [best, next] = (await find('')).items;
  assert.deepEqual([best.code, best.why, best.costCents], ['z-uae-5', '', 400]);
  assert.ok(next.why);
  assert.deepEqual((await find('saudi 10')).items.map((p) => p.code), ['z-sa-10']);
  const wrong = await site.fromAdmin('PATCH', '/api/telebey/plans/plan-starter', { as: site.admin(), body: { supplierCodes: { zetexa: 'made-up' } } });
  assert.equal(wrong.status, 400);
  assert.match(wrong.json.error, /Zetexa doesn’t sell made-up/);
  await admin('PATCH', 'plans/plan-starter', { supplierCodes: { zetexa: 'z-uae-10', firsty: '-' } });
  const state = row(await overview(), 'plan-starter').sellers;
  assert.deepEqual([state[0].code, state[0].picked, state[1].problem], ['z-uae-10', true, 'You chose not to buy this here.']);
  await buyer('plan-starter');
  assert.equal(zetexa.sold().at(-1), 'z-uae-10');
  // Empty is by itself again.
  await admin('PATCH', 'plans/plan-starter', { supplierCodes: { zetexa: '', firsty: '' } });
  assert.deepEqual(row(await overview(), 'plan-starter').sellers[0].picked, false);
});

test('somebody hears it once when a wallet gets low', async () => {
  const heard = async () => (await admin('GET', 'security/events?kind=supplier.low')).events.length;
  assert.equal(await heard(), 0);
  await admin('PUT', 'supplier/zetexa', { lowCents: zetexa.wallet + 100 });
  await check();
  await until(async () => (await heard()) === 1);
  await check();
  await check();
  assert.equal(await heard(), 1);
  const { checks } = await admin('GET', 'golive');
  assert.ok(checks.some((c) => c.name === 'Money at Zetexa' && c.state === 'should'));
  await admin('PUT', 'supplier/zetexa', { lowCents: 2000 });
});

test('who is switched off sells nothing, and its lines are still looked after', async () => {
  const { sims: [sim] } = await buyer('plan-saudi');
  const off = await admin('PUT', 'supplier/zetexa', { on: false });
  assert.deepEqual([account(off, 'zetexa').sells, account(off, 'zetexa').connected, off.name], [false, true, 'Firsty']);
  const got = await buyer();
  assert.deepEqual([got.zetexa, got.firsty], [0, 1]);
  zetexa.use(sim.iccid, 100);
  const { raw, headers } = zetexa.report(sim.iccid, 0);
  assert.equal((await site.ask('POST', '/api/supplier/webhook', { raw, headers })).status, 401, 'no secret was filled in');
  await check();
  assert.ok(zetexa.calls.some(([path, body]) => path === 'POST /v2/ESim-Usage' && body.iccid === sim.iccid));
  await admin('PUT', 'supplier/zetexa', { on: true });
});

test('a test account makes no eSIMs for customers while a live one is there', async () => {
  await admin('PUT', 'supplier/firsty', { keys: firstyTrial.login, live: false });
  await listsRead();
  await admin('PATCH', 'plans/plan-uae', { supplierCosts: { firsty: 1 } });
  const got = await buyer();
  assert.deepEqual([got.sims.length, got.zetexa, firstyTrial.esims.length], [1, 1, 0]);
  const state = await overview();
  assert.match(row(state, 'plan-uae').sellers.find((c) => c.supplier === 'firsty').problem, /test account/);
  // Its plans at the live account are kept apart, and so are the codes.
  assert.ok(account(state, 'firsty').left > 0);
  await admin('PUT', 'supplier/firsty', { keys: firsty.login, live: true });
  await listsRead();
  assert.equal(row(await overview(), 'plan-uae').sellers.find((c) => c.supplier === 'firsty').costCents, 900);
  assert.deepEqual([zetexa.strange, firsty.strange, trial.strange, firstyTrial.strange], [[], [], [], []]);
});
