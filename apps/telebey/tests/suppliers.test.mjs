// From paying to a line that works and stops, against a stand-in for the supplier.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { after, before, test } from 'node:test';
import { fakeContract } from './kit/contract.mjs';
import { openSite, until } from './kit/site.mjs';
import { fakeTelnyx } from './kit/telnyx.mjs';

const HERE = { 'x-geo-test': 'AE' };
let telnyx, contract, site, admin, dina, plans;
before(async () => {
  [telnyx, contract] = await Promise.all([fakeTelnyx(), fakeContract()]);
  site = await openSite({ env: { ...telnyx.env, TELNYX_SPN: 'TELEBEY', TELNYX_SIM_CARD_GROUP_ID: 'group-1' } });
  admin = site.admin();
  dina = site.member('dina');
  plans = new Map((await site.ask('GET', '/api/telebey/plans', { as: admin })).json.items.map((p) => [p.id, p]));
});
after(async () => {
  try { await site?.close(); } finally {
    telnyx?.stop();
    contract?.stop();
  }
});

const order = async (planId, quantity = 1, as = dina) => {
  const r = await site.ask('POST', '/api/telebey/orders', { as, body: { items: [{ id: planId, quantity }], simType: 'esim' }, headers: HERE });
  assert.equal(r.status, 201, r.text);
  return r.json.order.id;
};
const paid = async (id) => {
  const r = await site.ask('PATCH', `/api/telebey/orders/${id}`, { as: admin, body: { status: 'paid' } });
  assert.equal(r.status, 200, r.text);
  return r.json.item;
};
const lines = async (orderId, as = dina) => (await site.ask('GET', '/api/telebey/sims', { as })).json.items.filter((s) => !orderId || s.orderId === orderId);
const line = async (id) => (await lines()).find((s) => s.id === id);
/** What "Check all lines now" in Admin does. */
const check = async () => {
  const r = await site.ask('POST', '/api/telebey/supplier', { as: admin, body: { action: 'sync' } });
  assert.equal(r.status, 200, r.text);
  return r.json;
};
const steps = (state, action) => state.log.filter((l) => l.action === action);
const todo = async () => (await site.ask('GET', '/api/telebey/status', { as: admin })).json.todo.supplierFailed;
const bought = async (planId = 'plan-uae') => {
  const id = await order(planId);
  await paid(id);
  const [sim] = await lines(id);
  assert.ok(sim, 'the eSIM is there as soon as it is paid');
  return sim;
};

test('a paid eSIM is bought once, with our own name on it and never more data than was paid for', async () => {
  const sim = await bought();
  assert.deepEqual(telnyx.purchases, [{ amount: 1, status: 'standby', tags: [`${sim.orderId}-plan-uae-0`], sim_card_group_id: 'group-1', product: 'whitelabel', whitelabel_name: 'TELEBEY' }]);
  const card = telnyx.card(sim.iccid);
  assert.equal(sim.activationCode, `LPA:1$smdp.telnyx.test$${card.id}`);
  assert.equal(card.limit, plans.get('plan-uae').dataLimitMb);
  assert.deepEqual([sim.status, sim.apn], ['assigned', 'data00.telnyx']);
});

test('an answer that got lost buys nothing twice, and a code that comes later is waited for', async () => {
  const before = telnyx.purchases.length;
  Object.assign(telnyx, { loseAnswer: true, codeLater: 1 });
  const sim = await bought();
  telnyx.loseAnswer = false;
  assert.equal(telnyx.purchases.length, before + 1);
  assert.match(sim.activationCode, /^LPA:1\$/);
});

test('use is counted through the end of the month, and the limit moves along', async () => {
  const sim = await bought();
  const card = telnyx.card(sim.iccid);
  const all = plans.get('plan-uae').dataLimitMb;
  telnyx.use(sim.iccid, 100);
  await check();
  let now = await line(sim.id);
  assert.deepEqual([now.status, now.dataUsedMb, now.planDataLimitMb], ['active', 100, all]);
  assert.ok(now.expiresAt && now.usageAt);
  telnyx.use(sim.iccid, 4000);
  await check();
  assert.equal((await line(sim.id)).dataUsedMb, 4000);
  assert.equal(card.limit, all);
  // A new month: the counter of Telnyx starts again, and the package of the customer doesn't.
  telnyx.use(sim.iccid, 50);
  await check();
  now = await line(sim.id);
  assert.equal(now.dataUsedMb, 4050);
  assert.equal(card.limit, all - 4000);
  // Admin can put a number right, and counting goes on from there.
  await site.ask('PATCH', `/api/telebey/sims/${sim.id}`, { as: admin, body: { action: 'edit', dataUsedMb: 1000 } });
  telnyx.use(sim.iccid, 60);
  await check();
  assert.equal((await line(sim.id)).dataUsedMb, 1010);
});

test('a line stops when its plan is over, and goes on after a renewal', async () => {
  const sim = await bought();
  const card = telnyx.card(sim.iccid);
  telnyx.use(sim.iccid, 300);
  await check();
  assert.equal((await line(sim.id)).status, 'active');
  site.db().prepare('UPDATE telebey_sims SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 3_600_000).toISOString(), sim.id);
  await check();
  assert.equal(card.status, 'disabled');
  await check();
  // Off isn't blocked: the customer can still renew it.
  assert.equal((await line(sim.id)).status, 'active');
  assert.deepEqual(telnyx.actions.filter(([, i]) => i === sim.iccid).map(([a]) => a), ['disable']);

  const r = await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId: sim.id, planId: 'plan-uae' } });
  assert.equal(r.status, 201, r.text);
  await paid(r.json.order.id);
  assert.equal(card.status, 'standby');
  assert.equal(card.limit, 300 + plans.get('plan-uae').dataLimitMb);
  telnyx.use(sim.iccid, 340);
  await check();
  const now = await line(sim.id);
  assert.deepEqual([now.status, now.dataUsedMb], ['active', 40]);
  assert.ok(Date.parse(now.expiresAt) > Date.now());
});

test('used up is off too, until there is more data', async () => {
  const sim = await bought();
  const all = plans.get('plan-uae').dataLimitMb;
  telnyx.use(sim.iccid, all);
  await check();
  assert.equal(telnyx.card(sim.iccid).status, 'disabled');
  assert.equal((await line(sim.id)).status, 'active');
  const made = await site.ask('POST', '/api/telebey/plans', { as: admin, body: { name: '1GB extra', code: 'UP-1', kind: 'topup', dataLabel: '1GB', dataLimitMb: 1024, priceCents: 300, validityDays: 0, features: [], isActive: true, sortOrder: 90 } });
  assert.equal(made.status, 201, made.text);
  const topup = made.json.item;
  const r = await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId: sim.id, planId: topup.id } });
  assert.equal(r.status, 201, r.text);
  await paid(r.json.order.id);
  assert.equal(telnyx.card(sim.iccid).status, 'standby');
  assert.equal(telnyx.card(sim.iccid).limit, all + topup.dataLimitMb);
});

test('a stolen SIM goes off and stays off', async () => {
  const sim = await bought();
  telnyx.use(sim.iccid, 10);
  await check();
  const r = await site.ask('POST', '/api/telebey/sims/block', { as: dina, body: { simId: sim.id } });
  assert.equal(r.status, 200, r.text);
  const card = telnyx.card(sim.iccid);
  assert.equal(card.status, 'disabled');
  await check();
  assert.equal(card.status, 'disabled');
  assert.equal((await line(sim.id)).status, 'blocked');
  await site.ask('PATCH', `/api/telebey/sims/${sim.id}`, { as: admin, body: { action: 'unblock' } });
  assert.equal(card.status, 'standby');
});

test('somebody who switched a line off at Telnyx wins from us', async () => {
  const sim = await bought();
  telnyx.use(sim.iccid, 10);
  await check();
  telnyx.card(sim.iccid).status = 'disabled';
  await check();
  assert.equal((await line(sim.id)).status, 'blocked');
  assert.equal(telnyx.card(sim.iccid).status, 'disabled');
});

test('when the supplier is down, the order is tried again by itself', async () => {
  telnyx.down = true;
  const first = await order('plan-uae');
  await paid(first);
  assert.equal((await lines(first)).length, 0);
  assert.equal(await todo(), 1);
  const [failed] = steps((await site.ask('GET', '/api/telebey/supplier', { as: admin })).json, 'new eSIM');
  assert.deepEqual([failed.ok, failed.handled, failed.target], [false, false, first]);
  telnyx.down = false;
  const state = await check();
  assert.equal((await lines(first)).length, 1);
  assert.equal(steps(state, 'new eSIM').find((l) => l.id === failed.id).workedLater, true);
  assert.equal(await todo(), 0);
  // The renewal of a line too, with the data that was paid for.
  const sim = await bought();
  telnyx.use(sim.iccid, 5);
  await check();
  const r = await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId: sim.id, planId: 'plan-europe' } });
  telnyx.down = true;
  await paid(r.json.order.id);
  assert.equal(await todo(), 1);
  telnyx.down = false;
  await check();
  assert.equal(telnyx.card(sim.iccid).limit, 5 + plans.get('plan-europe').dataLimitMb);
  assert.equal(await todo(), 0);
});

test('everybody gets the package they paid for', async () => {
  telnyx.down = true;
  const small = await order('plan-uae');
  await paid(small);
  telnyx.down = false;
  const big = await order('plan-europe');
  await paid(big);
  // The first order is older and still waits. It must not get the bigger package of the second.
  assert.equal((await lines(small)).length, 0);
  const [mine] = await lines(big);
  assert.equal(telnyx.card(mine.iccid).limit, plans.get('plan-europe').dataLimitMb);
  await check();
  const [own] = await lines(small);
  assert.equal(telnyx.card(own.iccid).limit, plans.get('plan-uae').dataLimitMb);
});

test('three eSIMs in one order are three different ones', async () => {
  const id = await order('plan-saudi', 3);
  await paid(id);
  const got = await lines(id);
  assert.equal(new Set(got.map((s) => s.iccid)).size, 3);
});

test('the eSIM of a cancelled order stops working', async () => {
  const sim = await bought();
  telnyx.use(sim.iccid, 20);
  await check();
  const r = await site.ask('PATCH', `/api/telebey/orders/${sim.orderId}`, { as: admin, body: { status: 'cancelled' } });
  assert.equal(r.status, 200, r.text);
  assert.equal(telnyx.card(sim.iccid).status, 'disabled');
  await check();
  assert.equal(telnyx.card(sim.iccid).status, 'disabled');
});

test('a report only counts with the signature of Telnyx, and then its line is looked at again', async () => {
  const sim = await bought();
  const card = telnyx.card(sim.iccid);
  telnyx.use(sim.iccid, 77);
  const send = ({ raw, headers }) => site.ask('POST', '/api/supplier/webhook', { raw, headers });
  const about = { data: { event_type: 'something', payload: { sim_card_id: card.id } } };
  assert.equal((await send(telnyx.report(about, { key: generateKeyPairSync('ed25519').privateKey }))).status, 401);
  assert.equal((await send(telnyx.report(about, { at: Math.floor(Date.now() / 1000) - 600 }))).status, 401);
  const good = telnyx.report(about);
  assert.equal((await send({ ...good, raw: good.raw.replace('something', 'somethinG') })).status, 401);
  assert.equal((await line(sim.id)).dataUsedMb, 0);
  assert.equal((await send(good)).status, 200);
  await until(async () => (await line(sim.id)).dataUsedMb === 77);
});

test('Admin says what every connection is worth, and never a key', async () => {
  const r = await site.ask('GET', '/api/telebey/supplier', { as: admin });
  assert.deepEqual(r.json.providers.filter((p) => p.proven).map((p) => p.id), ['zetexa', 'firsty', 'telnyx']);
  assert.equal(r.json.unproven, false);
  assert.equal(r.json.webhookKey, 'TELNYX_PUBLIC_KEY');
  // Telnyx has no list of countries or packages, so none are shown.
  assert.equal(r.json.countries, 0);
  assert.deepEqual((await site.ask('GET', '/api/telebey/supplier/plans?supplier=telnyx', { as: admin })).json, { items: [], more: 0 });
  assert.equal((await site.ask('GET', '/api/telebey/supplier/plans?supplier=zetexa', { as: admin })).status, 404);
  assert.doesNotMatch(r.text, /test-key/);
});

/** One line of the Go Live list. */
const goLive = async (name) => (await site.ask('GET', '/api/telebey/golive', { as: admin })).json.checks.find((c) => c.name === name);

test('after switching to another supplier, every line stays where it came from', async () => {
  const code = (supplierCode) => site.ask('PATCH', '/api/telebey/plans/plan-uae', { as: admin, body: { supplierCode } });
  await code('telnyx-has-none');
  const old = await bought();
  telnyx.use(old.iccid, 25);
  await check();

  await site.stop();
  await site.start(contract.env);
  assert.equal((await code('UAE-10')).status, 200);
  const fresh = await bought();
  assert.deepEqual([contract.sold, contract.lines.get(fresh.iccid).packages], [[fresh.iccid], ['UAE-10']]);
  // Nobody said which APN it needs, so the customer doesn't get to see a made-up one.
  assert.equal(fresh.apn, '');
  assert.equal((await site.ask('POST', '/api/telebey/sims/activate', { as: dina, body: { simId: fresh.id } })).json.sim.status, 'active');
  contract.lines.get(fresh.iccid).usedMb = 40;
  telnyx.use(old.iccid, 90);
  const state = await check();
  assert.deepEqual([(await line(old.id)).dataUsedMb, (await line(fresh.id)).dataUsedMb], [90, 40]);
  assert.equal(state.lines.find((l) => l.id === 'http').lines, 1);
  assert.ok(state.lines.find((l) => l.id === 'telnyx').lines >= 1);
  assert.match((await goLive('Earlier supplier')).text, /still at Telnyx/);

  // A renewal and a report too.
  const renew = async (simId) => paid((await site.ask('POST', '/api/telebey/plans/buy', { as: dina, body: { simId, planId: 'plan-uae' } })).json.order.id);
  await renew(old.id);
  await renew(fresh.id);
  assert.equal(telnyx.card(old.iccid).limit, 90 + plans.get('plan-uae').dataLimitMb);
  assert.deepEqual(contract.lines.get(fresh.iccid).packages, ['UAE-10', 'UAE-10']);
  telnyx.use(old.iccid, 95);
  const { raw, headers } = telnyx.report({ data: { payload: { iccid: old.iccid } } });
  assert.equal((await site.ask('POST', '/api/supplier/webhook', { raw, headers })).status, 200);
  await until(async () => (await line(old.id)).dataUsedMb === 5);

  // One that is down doesn't keep the other from being checked.
  telnyx.down = true;
  contract.lines.get(fresh.iccid).usedMb = 60;
  await check();
  assert.equal((await line(fresh.id)).dataUsedMb, 60);
  telnyx.down = false;

  // A stolen SIM goes off at the supplier that has it. Without its keys, somebody has to do that there, and Admin says so.
  await site.stop();
  await site.start({ ...contract.env, TELNYX_API_KEY: '' });
  assert.equal((await goLive('Earlier supplier')).state, 'must');
  await site.ask('POST', '/api/telebey/sims/block', { as: dina, body: { simId: old.id } });
  const [step] = steps((await site.ask('GET', '/api/telebey/supplier', { as: admin })).json, 'block');
  assert.deepEqual([step.target, step.ok, step.supplier, /TELNYX_API_KEY/.test(step.message)], [old.iccid, false, 'Telnyx', true]);
  await site.stop();
  await site.start({ ...contract.env, TELNYX_API_KEY: telnyx.env.TELNYX_API_KEY });
  await check();
  assert.equal(telnyx.card(old.iccid).status, 'disabled');
});

test('a supplier without documents is never used without anybody knowing', async () => {
  const go = () => goLive('Supplier');
  await site.stop();
  await site.start({ SUPPLIER: 'miragetel', MIRAGETEL_API_KEY: 'k' });
  // No address of our own invention: the key would go to whoever has that name.
  let state = (await site.ask('GET', '/api/telebey/supplier', { as: admin })).json;
  assert.equal(state.name, null);
  assert.match(state.problem, /MIRAGETEL_API_URL/);
  assert.equal((await go()).state, 'must');

  await site.stop();
  await site.start({ SUPPLIER: 'miragetel', MIRAGETEL_API_KEY: 'k', MIRAGETEL_API_URL: 'http://localhost:9' });
  state = (await site.ask('GET', '/api/telebey/supplier', { as: admin })).json;
  assert.deepEqual([state.name, state.unproven], ['MirageTEL', true]);
  const check = await go();
  assert.deepEqual([check.state, /is a guess/.test(check.text)], ['must', true]);
});
