// HomeNet decides by itself: which address gets a yes, who waits, and who hears it when that changes.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const CSV = (n, from = 0) => 'iccid,imsi,k,opc\n' + Array.from({ length: n }, (_, i) => `8997155000000${String(from + i).padStart(5, '0')},90170${String(from + i).padStart(10, '0')},${'a'.repeat(32)},${'b'.repeat(32)}`).join('\n');
const HOME = '/api/telebey/homenet';

let site, admin;
const people = {};
const as = (name) => (people[name] ??= site.member(name));
const ask = async (name, body) => site.ask('POST', HOME, { as: as(name), body: { country: 'AE', kind: 'apartment', building: 'Marina Gate 1', ...body } });
const homes = async (name) => (await site.ask('GET', HOME, { as: as(name) })).json.homes;
const boss = async (body) => {
  const r = await site.ask('POST', `${HOME}/admin`, { as: admin, body });
  assert.equal(r.status, 200, r.text);
  return r.json;
};
const notices = async (name) => (await site.ask('GET', '/api/telebey/notices', { as: as(name) })).json.items.map((n) => n.kind);
const areaId = async (name) => (await site.ask('GET', HOME)).json.areas.find((a) => a.name === name).id;

before(async () => {
  site = await openSite();
  admin = site.admin();
});
after(() => site?.close());

test('a visitor sees where HomeNet works, and has to sign in for a place', async () => {
  await boss({ action: 'area', country: 'AE', city: 'Dubai', name: 'Dubai Marina', status: 'open', homesMax: 2 });
  await boss({ action: 'area', country: 'AE', city: 'Dubai', name: 'Al Barsha', status: 'soon' });
  await boss({ action: 'area', country: 'AE', city: 'Dubai', name: 'Hatta', status: 'closed' });
  const { json } = await site.ask('GET', HOME);
  assert.deepEqual(json.areas.map((a) => `${a.name} ${a.status}`), ['Al Barsha soon', 'Dubai Marina open', 'Hatta closed']);
  assert.ok(!JSON.stringify(json).includes('homesMax') && !JSON.stringify(json).includes('homes_max'), 'how much room there is stays ours');
  assert.deepEqual([json.homes, json.companies, json.countries], [[], [], ['AE']]);
  assert.ok(json.cities.AE.includes('Dubai'));
  assert.equal((await site.ask('POST', HOME, { body: { areaId: json.areas[1].id, building: 'x', unit: '1' } })).status, 401);
});

test('as long as there is nothing to buy, everybody waits', async () => {
  const r = await ask('amal', { city: 'Dubai', area: 'dubai  marina', unit: 'Apt 1404' });
  assert.deepEqual([r.status, r.json.home.state, r.json.home.reason], [200, 'waiting', 'soon']);
});

test('the first package lets in who waits, and tells them', async () => {
  const profile = await site.ask('POST', '/api/telebey/profiles', { as: admin, body: { title: 'Home 300', apn: 'home.telebey', ambrDlValue: 300, ambrDlUnit: 2, ambrUlValue: 50, ambrUlUnit: 2, qosIndex: 8, sliceSst: 1, arpPriority: 9 } });
  const plan = await site.ask('POST', '/api/telebey/plans', { as: admin, body: { id: 'home-300', name: 'HomeNet 300', kind: 'homenet', priceCents: 5900, dataLimitMb: -1, dataLabel: 'Unlimited', validityDays: 30, profileId: profile.json.item.id } });
  assert.equal(plan.status, 201, plan.text);
  const [home] = await homes('amal');
  assert.equal(home.state, 'approved');
  const days = (Date.parse(home.heldUntil) - Date.now()) / 86_400_000;
  assert.ok(days > 13.9 && days < 14.1, `kept for ${days} days`);
  assert.deepEqual(await notices('amal'), ['homeReady']);
  const shop = (await site.ask('GET', HOME)).json;
  assert.deepEqual(shop.packages.map((p) => [p.id, p.priceCents, p.speed]), [['home-300', 5900, { down: 300, downUnit: 2, up: 50, upUnit: 2 }]]);
  // It is no plan for a phone, so it isn't among those.
  const plans = (await site.ask('GET', '/api/telebey/plans')).json;
  assert.ok(![...plans.items, ...plans.topups].some((p) => p.id === 'home-300'));
});

test('the same address again is the same place, however it is written', async () => {
  const r = await ask('amal', { city: 'DUBAI', area: 'Dubai Marina', building: 'marina gate, 1', unit: '#1404' });
  assert.equal(r.json.home.state, 'approved');
  assert.equal((await homes('amal')).length, 1);
});

test('two customers at one address: a person looks, and nobody learns that somebody lives there', async () => {
  const r = await ask('badr', { city: 'Dubai', area: 'Dubai Marina', unit: 'flat 1404' });
  assert.deepEqual([r.json.home.state, r.json.home.reason], ['check', 'double']);
  assert.ok(!r.text.includes('amal'));
  const { homes: all } = (await site.ask('GET', `${HOME}/admin`, { as: admin })).json;
  await boss({ action: 'refuse', id: all.find((h) => h.userId === 'authentic:badr').id });
  assert.deepEqual((await homes('badr')).map((h) => [h.state, h.reason]), [['refused', 'person']]);
  assert.deepEqual(await notices('badr'), ['homeNo']);
  // Asking again doesn't change what a person decided.
  assert.equal((await ask('badr', { city: 'Dubai', area: 'Dubai Marina', unit: '1404' })).json.home.state, 'refused');
});

test('a full area puts the next one in line, and who asked first goes first', async () => {
  assert.equal((await ask('carl', { city: 'Dubai', area: 'Dubai Marina', unit: '1' })).json.home.state, 'approved');
  assert.deepEqual(Object.values((await ask('dana', { city: 'Dubai', area: 'Dubai Marina', unit: '2' })).json.home).slice(1, 3), ['waiting', 'full']);
  assert.equal((await ask('ella', { city: 'Dubai', area: 'Dubai Marina', unit: '3' })).json.home.state, 'waiting');
  const [place] = await homes('carl');
  // Only their own place can be given up.
  assert.equal((await site.ask('POST', `${HOME}/homes/${place.id}`, { as: as('dana'), body: { action: 'leave' } })).status, 409);
  assert.equal((await site.ask('POST', `${HOME}/homes/${place.id}`, { as: as('carl'), body: { action: 'leave' } })).status, 200);
  assert.deepEqual(await homes('carl'), []);
  assert.equal((await homes('dana'))[0].state, 'approved');
  assert.equal((await homes('ella'))[0].state, 'waiting');
  assert.deepEqual(await notices('dana'), ['homeReady']);
});

test('soon, never and unknown each get their own answer', async () => {
  assert.deepEqual(Object.values((await ask('fay', { city: 'Dubai', area: 'Al Barsha', unit: '9' })).json.home).slice(1, 3), ['waiting', 'soon']);
  assert.deepEqual(Object.values((await ask('fay', { areaId: await areaId('Hatta'), unit: '9' })).json.home).slice(1, 3), ['refused', 'area']);
  assert.deepEqual(Object.values((await ask('fay', { city: 'Ajman', area: 'Rashidiya 3', unit: '9' })).json.home).slice(1, 3), ['waiting', 'area']);
  // Somebody else says it another way. Admin puts both in one area and opens it.
  assert.equal((await ask('gus', { city: 'ajman', area: 'Al Rashidiya', unit: '10' })).json.home.state, 'waiting');
  let state = await boss({ action: 'area', country: 'AE', city: 'Ajman', name: 'Al Rashidiya', status: 'open' });
  assert.equal((await homes('gus'))[0].state, 'approved');
  assert.deepEqual(state.asked, [{ country: 'AE', city: 'Ajman', area: 'Rashidiya 3', homes: 1 }]);
  state = await boss({ action: 'same', country: 'AE', city: 'Ajman', area: 'Rashidiya 3', areaId: await areaId('Al Rashidiya') });
  assert.deepEqual(state.asked, []);
  assert.deepEqual((await homes('fay')).find((h) => h.city === 'Ajman').state, 'approved');
  await boss({ action: 'area', id: await areaId('Hatta'), status: 'open' });
  assert.equal((await homes('fay')).find((h) => h.area === 'Hatta').state, 'approved');
});

test('half an address, another country or a made-up area is refused in plain words', async () => {
  const wrong = [
    [{ city: '', area: 'x y', unit: '1' }, 'Fill in your city.'],
    [{ city: 'Dubai', area: '', unit: '1' }, 'Fill in your area, such as Al Barsha.'],
    [{ city: 'Dubai', area: 'Dubai Marina', building: ' . ', unit: '1' }, 'Fill in the name or number of the building or villa.'],
    [{ city: 'Dubai', area: 'Dubai Marina', unit: '' }, 'Fill in the number of your apartment.'],
    [{ country: 'NL', city: 'Utrecht', area: 'Lombok', unit: '1' }, 'HomeNet isn’t in that country.'],
    [{ areaId: 'area-nothing', unit: '1' }, 'That area just changed. Choose it again.']
  ];
  for (const [body, error] of wrong) {
    const r = await ask('hugo', body);
    assert.deepEqual([r.status, r.json.error], [400, error]);
  }
  assert.equal((await ask('hugo', { kind: 'villa', city: 'Dubai', area: 'Hatta', building: 'Villa 7' })).json.home.state, 'approved');
});

test('nobody orders from a country where we don’t sell', async () => {
  const dutch = await site.ask('POST', `${HOME}?geo_test=NL`, { as: as('hugo'), body: { city: 'Dubai', area: 'Hatta', building: 'x1', unit: '2' }, headers: { 'x-geo-test': 'NL' } });
  assert.equal(dutch.status, 403, dutch.text);
  assert.match(dutch.json.error, /You can’t order or switch on a SIM from the Netherlands yet/);
  const order = await site.ask('POST', `${HOME}/order?geo_test=NL`, { as: as('amal'), body: { homeId: 'x', planId: 'home-300', totalCents: 1 }, headers: { 'x-geo-test': 'NL' } });
  assert.equal(order.status, 403);
});

test('an account can have three addresses, unless Admin allows more', async () => {
  for (const unit of ['11', '12']) assert.equal((await ask('gus', { city: 'Ajman', area: 'Al Rashidiya', unit })).status, 200);
  const more = await ask('gus', { city: 'Ajman', area: 'Al Rashidiya', unit: '13' });
  assert.deepEqual([more.status, more.json.error], [400, 'That’s the most addresses for one account. Message us if you need more.']);
  await boss({ action: 'rules', homesPerAccount: 4 });
  assert.equal((await ask('gus', { city: 'Ajman', area: 'Al Rashidiya', unit: '13' })).json.home.state, 'approved');
  assert.equal((await site.ask('POST', `${HOME}/admin`, { as: admin, body: { action: 'rules', homesPerAccount: 0 } })).status, 409);
});

const orderOf = async (name, body) => site.ask('POST', `${HOME}/order`, { as: as(name), body: { planId: 'home-300', name: 'Amal N', phone: '+971501234567', ...body } });
test('ordering: only for a yes, only their own, only at today’s price, and one order per address', async () => {
  const [amal] = await homes('amal');
  assert.deepEqual((await site.ask('GET', HOME)).json.routers, [], 'what is sold out isn’t offered');
  const inShop = (await site.ask('GET', '/api/telebey/products')).json.items.find((p) => p.category === 'Routers');
  await site.ask('PATCH', `/api/telebey/products/${inShop.id}`, { as: admin, body: { stock: 5 } });
  const router = (await site.ask('GET', HOME)).json.routers[0];
  assert.equal(router.id, inShop.id);
  const total = 5900 + router.priceCents + 500;
  assert.equal((await orderOf('badr', { homeId: amal.id, totalCents: 6400 })).status, 409);
  assert.equal((await orderOf('ella', { homeId: (await homes('ella'))[0].id, totalCents: 6400 })).json.error, 'HomeNet can’t come to this address yet.');
  assert.equal((await orderOf('amal', { homeId: amal.id, totalCents: 1 })).json.error, 'A price has changed. Check the new total and order again.');
  assert.equal((await orderOf('amal', { homeId: amal.id, routerId: 'prod-nothing', totalCents: total })).json.error, 'That router just sold out. Choose another one.');
  const phonePlan = (await site.ask('GET', '/api/telebey/plans')).json.items[0].id;
  assert.equal((await orderOf('amal', { homeId: amal.id, planId: phonePlan, totalCents: total })).status, 409);

  const before = router && (await site.ask('GET', '/api/telebey/products')).json.items.find((p) => p.id === router.id).stock;
  const [a, b] = await Promise.all([1, 2].map(() => orderOf('amal', { homeId: amal.id, routerId: router.id, totalCents: total })));
  assert.deepEqual([a.status, b.status], [201, 201], a.text + b.text);
  assert.equal(a.json.order.id, b.json.order.id);
  assert.equal(a.json.order.totalCents, total);
  assert.equal(a.json.order.shipping.address, 'Marina Gate 1, Apt 1404, Dubai Marina');
  assert.equal((await site.ask('GET', '/api/telebey/products')).json.items.find((p) => p.id === router.id).stock, before - 1);
  assert.equal((await orderOf('amal', { homeId: amal.id, totalCents: 6400 })).json.error, 'There’s already an order for this address. Pay it, or cancel it to choose something else.');
  const pay = await site.ask('POST', `/api/telebey/orders/${a.json.order.id}/pay`, { as: as('amal') });
  assert.equal(pay.json.url, 'http://localhost/pay', pay.text);
});

test('a cancelled order gives the place back, and a paid one becomes a line with the speed of the package', async () => {
  let [home] = await homes('amal');
  assert.equal(home.state, 'ordered');
  assert.equal((await site.ask('POST', `/api/telebey/orders/${home.order.id}/cancel`, { as: as('amal') })).status, 200);
  [home] = await homes('amal');
  assert.equal(home.state, 'approved');

  const { json } = await orderOf('amal', { homeId: home.id, totalCents: 6400 });
  await site.ask('POST', '/api/telebey/sims', { as: admin, body: { csv: CSV(3), simType: 'physical' } });
  const paid = await site.ask('PATCH', `/api/telebey/orders/${json.order.id}`, { as: admin, body: { status: 'paid' } });
  assert.equal(paid.status, 200, paid.text);
  [home] = await homes('amal');
  assert.equal(home.line.status, 'assigned');
  assert.equal(home.line.planName, 'HomeNet 300');
  const [line] = (await site.ask('GET', '/api/telebey/sims', { as: as('amal') })).json.items;
  assert.deepEqual([line.nickname, line.apn, line.place, line.payer], ['Marina Gate 1, Apt 1404', 'home.telebey', 'Marina Gate 1, Apt 1404', null]);
  const { items } = (await site.ask('GET', '/api/telebey/subscribers', { as: admin })).json;
  const net = items.find((s) => s.apn === 'home.telebey');
  assert.deepEqual([net.ambrDlValue, net.ambrDlUnit, net.ambrUlValue, net.ambrUlUnit, net.qosIndex, net.subscriberStatus], [300, 2, 50, 2, 8, 1]);
});

test('a HomeNet line renews with a HomeNet package, and a phone with a plan for phones', async () => {
  const [{ line }] = await homes('amal');
  await site.ask('PATCH', `/api/telebey/sims/${line.id}`, { as: admin, body: { action: 'switch-on' } });
  const { items, topups, homenet } = (await site.ask('GET', '/api/telebey/plans')).json;
  assert.ok(homenet.some((p) => p.id === 'home-300') && !items.some((p) => p.kind !== 'plan'));
  const buy = (planId, simId = line.id) => site.ask('POST', '/api/telebey/plans/buy', { as: as('amal'), body: { planId, simId } });
  assert.equal((await buy(items[0].id)).json.error, 'That plan is for phones. Choose a HomeNet package.');
  if (topups[0]) assert.equal((await buy(topups[0].id)).json.error, 'There’s no extra data for HomeNet. Renew it instead.');
  const r = await buy('home-300');
  assert.equal(r.json.order?.items[0].renewSimId, line.id, r.text);
});

test('moving house takes the line along, but only to an address that got a yes', async () => {
  const [old] = await homes('amal');
  await ask('amal', { city: 'Dubai', area: 'Al Barsha', building: 'Tower 5', unit: '20' });
  const wait = (await homes('amal')).find((h) => h.area === 'Al Barsha');
  const move = (to, from) => site.ask('POST', `${HOME}/homes/${to}`, { as: as('amal'), body: { action: 'move', from } });
  assert.equal((await move(wait.id, old.id)).json.error, 'HomeNet can’t come to this address yet.');
  await boss({ action: 'area', id: await areaId('Al Barsha'), status: 'open' });
  assert.equal((await move(wait.id, (await homes('gus'))[0].id)).status, 409);
  assert.equal((await move(wait.id, old.id)).status, 200);
  const now = await homes('amal');
  assert.deepEqual(now.map((h) => [h.area, h.state, h.line?.id]), [['Al Barsha', 'ordered', old.line.id]]);
  assert.equal((await site.ask('GET', '/api/telebey/sims', { as: as('amal') })).json.items[0].nickname, 'Tower 5, 20');
  // The old place is free again, for who was in line.
  assert.equal((await homes('ella'))[0].state, 'approved');
});

test('Admin only: strangers and customers can’t open areas or say yes', async () => {
  for (const who of [undefined, as('amal')]) {
    assert.equal((await site.ask('GET', `${HOME}/admin`, { as: who })).status, 401);
    assert.equal((await site.ask('POST', `${HOME}/admin`, { as: who, body: { action: 'area', country: 'AE', city: 'Dubai', status: 'open' } })).status, 401);
  }
});

test('an area with customers can’t be thrown away, and an empty one can', async () => {
  const r = await site.ask('POST', `${HOME}/admin`, { as: admin, body: { action: 'remove-area', id: await areaId('Dubai Marina') } });
  assert.equal(r.json.error, 'Customers have a place here. Close the area instead, so nobody new comes in.');
  await boss({ action: 'area', country: 'AE', city: 'Fujairah', name: '', status: 'open' });
  // Without a name it is the whole city.
  assert.equal((await ask('ivy', { city: 'Fujairah', area: 'Anywhere', unit: '1' })).json.home.state, 'approved');
  const [home] = await homes('ivy');
  await site.ask('POST', `${HOME}/homes/${home.id}`, { as: as('ivy'), body: { action: 'leave' } });
  const { areas } = await boss({ action: 'remove-area', id: (await site.ask('GET', HOME)).json.areas.find((a) => a.city === 'Fujairah').id });
  assert.ok(!areas.some((a) => a.city === 'Fujairah'));
});

test('a deleted customer leaves no address behind', async () => {
  const r = await site.ask('DELETE', '/api/telebey/customers?email=ella@example.com', { as: admin });
  assert.equal(r.status, 200, r.text);
  const { homes: all } = (await site.ask('GET', `${HOME}/admin`, { as: admin })).json;
  assert.ok(!all.some((h) => h.userEmail === 'ella@example.com' || h.userId === 'authentic:ella'));
});
