// Zetexa, from the keys in Admin to a line that works, against a stand-in that answers the way Zetexa's own documents say.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite, until } from './kit/site.mjs';
import { fakeZetexa } from './kit/zetexa.mjs';

const HERE = { 'x-geo-test': 'AE' };
let trial, zetexa, site, dina;
before(async () => {
  // The test account and the live one, each with their own keys, eSIMs and packages.
  [trial, zetexa] = await Promise.all([fakeZetexa(1), fakeZetexa(2)]);
  Object.assign(trial, { login: { ...trial.login, ZETEXA_ACCESS_TOKEN: 'zx-trial' }, wallet: 100_000 });
  site = await openSite({ speed: 60, env: { ZETEXA_CALLS_PER_MINUTE: '6000' }, hosts: { 'https://apistg.zetexa.com': trial.url, 'https://api.zetexa.com': zetexa.url } });
  trial.now = zetexa.now = () => site.now();
  dina = site.member('dina');
});
after(async () => {
  try { await site?.close(); } finally {
    trial?.stop();
    zetexa?.stop();
  }
});

const admin = async (method, path, body) => {
  const r = await site.ask(method, `/api/telebey/${path}`, { as: site.admin(), body });
  assert.ok(r.status < 300, `${method} ${path}: ${r.status} ${r.text}`);
  return r.json;
};
const account = (overview) => overview.accounts.find((a) => a.id === 'zetexa');
const connect = (body) => site.ask('PUT', '/api/telebey/supplier/zetexa', { as: site.admin(), body });
const order = async (planId, quantity = 1) => {
  const r = await site.ask('POST', '/api/telebey/orders', { as: dina, body: { items: [{ id: planId, quantity }], simType: 'esim' }, headers: HERE });
  assert.equal(r.status, 201, r.text);
  return r.json.order.id;
};
const pay = (id) => admin('PATCH', `orders/${id}`, { status: 'paid' });
const lines = async (orderId) => (await site.ask('GET', '/api/telebey/sims', { as: dina })).json.items.filter((s) => s.orderId === orderId);
const line = async (iccid) => (await site.ask('GET', '/api/telebey/sims', { as: dina })).json.items.find((s) => s.iccid === iccid);
/** What "Check all lines now" in Admin does. It also tries again what failed. */
const check = () => admin('POST', 'supplier', { action: 'sync' });
const bought = async (planId = 'plan-uae') => {
  const id = await order(planId);
  await pay(id);
  const [sim] = await lines(id);
  assert.ok(sim, 'the eSIM is there as soon as it is paid');
  return sim;
};
const report = ({ raw, headers }) => site.ask('POST', '/api/supplier/webhook', { raw, headers });
const failed = (state, target = '') => state.log.filter((l) => !l.ok && !l.handled && (!target || l.target === target));

test('the keys are tried first, saved locked, and never shown again', async () => {
  const wrong = await connect({ keys: { ...trial.login, ZETEXA_PASSWORD: 'wrong' }, on: true });
  assert.equal(wrong.status, 400);
  assert.match(wrong.json.error, /Zetexa said no, so nothing was saved/);
  assert.equal(account(await admin('GET', 'supplier')).connected, false);
  for (const keys of [{ ZETEXA_API_URL: 'https://elsewhere.test' }, { STRIPE_SECRET_KEY: 'x' }, { ZETEXA_ACCESS_TOKEN: 'two words' }]) assert.equal((await connect({ keys })).status, 400, JSON.stringify(keys));
  // Half of it isn't enough.
  assert.equal((await connect({ keys: { ZETEXA_EMAIL: trial.login.ZETEXA_EMAIL }, on: true })).status, 400);

  const right = await connect({ keys: trial.login, on: true });
  assert.equal(right.status, 200, right.text);
  const a = account(right.json);
  assert.deepEqual([a.connected, a.sells, a.live, a.wallet.cents], [true, true, false, trial.wallet]);
  assert.deepEqual(a.fields.map((f) => [f.name, f.filled, f.value]), [
    ['ZETEXA_ACCESS_TOKEN', true, ''], ['ZETEXA_EMAIL', true, trial.login.ZETEXA_EMAIL], ['ZETEXA_PASSWORD', true, ''], ['ZETEXA_WEBHOOK_SECRET', false, '']
  ]);
  const saved = JSON.stringify(site.db().prepare('SELECT * FROM telebey_suppliers').all());
  for (const secret of [trial.login.ZETEXA_ACCESS_TOKEN, trial.login.ZETEXA_PASSWORD]) {
    assert.ok(!right.text.includes(secret) && !saved.includes(secret) && !site.log.includes(secret), 'nobody can read the keys');
  }
  const log = (await admin('GET', 'security/events?kind=supplier.keys')).events;
  assert.equal(log[0]?.who, 'boss');
  // Only with the second step of the last ten minutes.
  const { headers } = site.admin();
  assert.notEqual((await site.ask('PUT', '/api/telebey/supplier/zetexa', { as: { headers: { authorization: headers.authorization } }, body: { on: false } })).status, 200);
});

test('every plan finds its package by itself, and what nobody can deliver isn’t sold', async () => {
  await until(async () => account(await admin('GET', 'supplier')).packages.count > 0);
  const { plans } = await admin('GET', 'supplier');
  const found = Object.fromEntries(plans.map((p) => [p.id, p.sellers[0]]));
  assert.deepEqual(['plan-uae', 'plan-saudi', 'plan-gcc', 'plan-europe', 'plan-starter'].map((id) => [found[id].code, found[id].costCents]), [
    ['z-uae-10', 650], ['z-sa-10', 700], ['z-gulf-15', 1225], ['z-europe-20', 1100], ['z-uae-5', 400]
  ]);
  // It has to work in every country of the site.
  assert.equal(found['plan-trip'].code, undefined);
  assert.ok(found['plan-trip'].hints.length);
  const r = await site.ask('POST', '/api/telebey/orders', { as: dina, body: { items: [{ id: 'plan-trip', quantity: 1 }], simType: 'esim' }, headers: HERE });
  assert.equal(r.status, 400, r.text);
  assert.match(r.json.error, /^We can’t deliver Short Trip right now\./);
  // What we pay, and to whom, is nobody's business.
  const shown = await site.ask('GET', '/api/telebey/plans');
  assert.ok(shown.json.items.length && !/supplier|z-uae/i.test(shown.text));
});

test('an order goes to Zetexa once, and says nothing about the customer', async () => {
  const id = await order('plan-uae');
  await pay(id);
  assert.equal(trial.orders.length, 1);
  const [{ package_id, quantity, country, first_name, last_name, address, email, reseller_orderid_name, reseller_orderid }] = trial.orders;
  assert.deepEqual({ package_id, quantity, country, reseller_orderid_name, reseller_orderid }, { package_id: 'z-uae-10', quantity: 1, country: 'AE', reseller_orderid_name: 'telebey_order', reseller_orderid: `${id}:plan-uae:0` });
  assert.ok(first_name && last_name === id && address && email === trial.login.ZETEXA_EMAIL);
  assert.ok(!JSON.stringify(trial.calls).toLowerCase().includes('dina'), 'Zetexa doesn’t hear who buys');
  const [sim] = await lines(id);
  assert.deepEqual([sim.iccid, sim.activationCode, sim.status, sim.planId], [trial.orders[0].iccid, `LPA:1$smdp.zetexa.test$${trial.orders[0].order_id}`, 'assigned', 'plan-uae']);
  assert.equal('supplier' in sim, false);
  assert.deepEqual(trial.strange, []);
});

test('an eSIM that is already here is no eSIM for somebody else', async () => {
  trial.repeat = trial.orders[0].iccid;
  const id = await order('plan-uae');
  await pay(id);
  trial.repeat = '';
  assert.equal((await lines(id)).length, 0);
  const [step] = failed(await admin('GET', 'supplier'), id);
  assert.match(step.message, /already here/);
  // It isn't bought over and over.
  await check();
  assert.equal(trial.orders.length, 2);
  await admin('POST', 'supplier', { action: 'handled', id: step.id });
  await admin('PATCH', `orders/${id}`, { status: 'cancelled' });
});

test('from the test account to the live one: what was bought before is put aside', async () => {
  const [old] = trial.orders;
  // The live account has keys of its own.
  assert.equal((await connect({ live: true })).status, 400);
  const r = await connect({ keys: { ...zetexa.login, ZETEXA_WEBHOOK_SECRET: zetexa.secret }, live: true });
  assert.equal(r.status, 200, r.text);
  const a = account(r.json);
  assert.deepEqual([a.live, a.connected, a.lines, a.wallet.cents], [true, true, 0, zetexa.wallet]);
  assert.equal(site.db().prepare('SELECT supplier FROM telebey_sims WHERE iccid = ?').get(old.iccid).supplier, 'zetexa-test');
  await until(async () => account(await admin('GET', 'supplier')).packages.count > 0);
  // Nobody asks the live account about an eSIM of the test account.
  await check();
  assert.ok(!zetexa.calls.some(([, body]) => body.iccid === old.iccid));
  assert.deepEqual(failed(await admin('GET', 'supplier')), []);
});

test('an answer that got lost buys nothing twice', async () => {
  const before = zetexa.orders.length;
  zetexa.loseAnswer = 1;
  const sim = await bought();
  assert.equal(zetexa.orders.length, before + 1);
  assert.equal(sim.iccid, zetexa.orders.at(-1).iccid);
  assert.deepEqual(failed(await admin('GET', 'supplier')), []);
});

test('nothing happened, so it is ordered again as soon as that is sure', async () => {
  const before = zetexa.orders.length;
  zetexa.broken = 1;
  const id = await order('plan-uae');
  await pay(id);
  assert.deepEqual([(await lines(id)).length, zetexa.orders.length], [0, before]);
  // An order can still be on its way for a while.
  await check();
  assert.equal(zetexa.orders.length, before);
  await site.ahead(0.1);
  await check();
  assert.equal(zetexa.orders.length, before + 1);
  assert.equal((await lines(id)).length, 1);
  assert.deepEqual(failed(await admin('GET', 'supplier')), []);
});

test('when nobody can tell, a person looks and says it may be bought again', async () => {
  const before = zetexa.orders.length;
  // Somebody buys the same by hand, just when our answer gets lost.
  Object.assign(zetexa, { loseAnswer: 1, meanwhile: () => { zetexa.meanwhile = null; zetexa.byHand('z-uae-10'); } });
  const id = await order('plan-uae');
  await pay(id);
  await site.ahead(0.1);
  await check();
  assert.equal(zetexa.orders.length, before + 2);
  assert.equal((await lines(id)).length, 0);
  const [step] = failed(await admin('GET', 'supplier'), id);
  assert.deepEqual([step.action, step.unclear, step.supplier], ['new eSIM', true, 'Zetexa']);
  assert.match(step.message, /isn’t clear whether it was bought/);
  await admin('POST', 'supplier', { action: 'again', id: step.id });
  await until(async () => (await lines(id)).length === 1);
  assert.equal(zetexa.orders.length, before + 3);
  assert.deepEqual(failed(await admin('GET', 'supplier')), []);
});

test('an eSIM that isn’t ready yet is waited for', async () => {
  const before = zetexa.orders.length;
  zetexa.codeLater = 2;
  const id = await order('plan-uae');
  await pay(id);
  assert.equal((await lines(id)).length, 0);
  zetexa.codeLater = 0;
  await check();
  assert.equal((await lines(id)).length, 1);
  assert.equal(zetexa.orders.length, before + 1);
});

test('an empty wallet is said out loud, and the order goes on once there is money', async () => {
  const before = zetexa.orders.length;
  const { wallet } = zetexa;
  zetexa.wallet = 300;
  const id = await order('plan-uae');
  await pay(id);
  assert.equal((await lines(id)).length, 0);
  // Asked first, so it isn't even ordered.
  assert.equal(zetexa.orders.length, before);
  const [step] = failed(await admin('GET', 'supplier'), id);
  assert.match(step.message, /There is 3\.00 USD in the wallet at Zetexa and this costs 6\.50/);
  await until(async () => (await admin('GET', 'security')).incidents.some((i) => /Zetexa/.test(i.title) && i.level === 'high'));
  assert.ok(account(await admin('GET', 'supplier')).empty);
  zetexa.wallet = wallet;
  await check();
  assert.equal((await lines(id)).length, 1);
  assert.equal(account(await admin('GET', 'supplier')).empty, false);
});

test('a line starts with the first data, ends when Zetexa says so, and shows what is used', async () => {
  Object.assign(zetexa, { unit: 'KB', zone: 3 });
  const { iccid } = await bought();
  await check();
  assert.equal((await line(iccid)).status, 'assigned');
  zetexa.use(iccid, 100);
  // Nobody believes a report with the wrong seal.
  assert.equal((await report(zetexa.report(iccid, 0, 'wrong'))).status, 401);
  assert.equal((await report(zetexa.report(iccid, 0))).status, 200);
  const live = await until(async () => { const l = await line(iccid); return l.status === 'active' && l; });
  // Its clock is three hours ahead, and a plan of 30 days is 30 days.
  assert.ok(Math.abs(Date.parse(live.expiresAt) - site.now() - 30 * 86_400_000) < 60_000, live.expiresAt);
  // The unit isn't in its documents, so nothing is shown before it is sure.
  assert.equal(live.dataUsedMb, 0);
  zetexa.use(iccid, 9150);
  await site.ahead(0.1);
  await report(zetexa.report(iccid, 90));
  await until(async () => (await line(iccid)).dataUsedMb === 9250);
  assert.deepEqual(account(await admin('GET', 'supplier')).counter, { unit: 'KB', countsLeft: false, learned: true });
  assert.ok(account(await admin('GET', 'supplier')).reports.last);
});

test('a renewal is added once, also when the answer gets lost', async () => {
  const sim = await bought();
  zetexa.use(sim.iccid, 500);
  await report(zetexa.report(sim.iccid, 0));
  await until(async () => (await line(sim.iccid)).status === 'active');
  const before = zetexa.topups.length;
  zetexa.loseAnswer = 1;
  const r = await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId: sim.id, planId: 'plan-uae' } });
  assert.equal(r.status, 201, r.text);
  await pay(r.json.order.id);
  await check();
  assert.deepEqual(zetexa.topups.slice(before), [[sim.iccid, 'z-uae-10']]);
  assert.deepEqual(failed(await admin('GET', 'supplier')), []);
  // What doesn't fit on this eSIM can't be paid.
  zetexa.esims.get(sim.iccid).not = ['z-uae-5'];
  const no = await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId: sim.id, planId: 'plan-starter' } });
  assert.equal(no.status, 409, no.text);
  assert.match(no.json.error, /can’t be added to this line/);
});

test('a cancelled order is paid back when nobody used it, and otherwise somebody blocks it there', async () => {
  const unused = await bought();
  const { wallet } = zetexa;
  await admin('PATCH', `orders/${unused.orderId}`, { status: 'cancelled' });
  assert.equal(zetexa.refunds.length, 1);
  assert.equal(zetexa.wallet, wallet + 650);

  const used = await bought();
  zetexa.use(used.iccid, 10);
  await report(zetexa.report(used.iccid, 0));
  await until(async () => (await line(used.iccid)).status === 'active');
  await admin('PATCH', `orders/${used.orderId}`, { status: 'cancelled' });
  assert.equal(zetexa.refunds.length, 1);
  const [step] = failed(await admin('GET', 'supplier'), used.iccid);
  assert.deepEqual([step.action, step.supplier], ['block', 'Zetexa']);
  assert.match(step.message, /partner portal/);
  // It stops by itself when its plan is over, and then nobody has to do anything.
  await site.ahead(31 * 24);
  await check();
  assert.deepEqual(failed(await admin('GET', 'supplier'), used.iccid), []);
});

test('back to the test account, everything there is as it was', async () => {
  const mine = zetexa.orders.at(-1).iccid;
  const r = await connect({ keys: trial.login, live: false });
  assert.equal(r.status, 200, r.text);
  const { supplier: at } = site.db().prepare('SELECT supplier FROM telebey_sims WHERE iccid = ?').get(mine);
  assert.equal(at, 'zetexa-live');
  assert.equal(site.db().prepare('SELECT supplier FROM telebey_sims WHERE iccid = ?').get(trial.orders[0].iccid).supplier, 'zetexa');
  assert.ok(account(r.json).left > 0, 'Admin says that customers have lines at the live account');
  const { checks } = await admin('GET', 'golive');
  assert.ok(checks.some((c) => c.name === 'Earlier supplier' && c.state === 'must'), 'and so does Go Live');
  assert.deepEqual([...trial.strange, ...zetexa.strange], []);
});

test('its keys only go when no customer has a line there', async () => {
  const drop = () => site.ask('DELETE', '/api/telebey/supplier/zetexa', { as: site.admin() });
  const no = await drop();
  assert.equal(no.status, 409);
  assert.match(no.json.error, /1 line of customers is still at Zetexa/);
  await admin('PATCH', `orders/${trial.orders[0].reseller_orderid.split(':')[0]}`, { status: 'cancelled' });
  const yes = await drop();
  assert.equal(yes.status, 200, yes.text);
  const a = account(yes.json);
  assert.deepEqual([a.connected, a.sells, a.fields.some((f) => f.filled)], [false, false, false]);
});
