// Companies that are a customer: the site decides who can start, and everybody only sees what is theirs.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const ALL = '/api/telebey/companies';
const LPA = (i) => `LPA:1$smdp.example.com$${i}`;
const FIRM = { name: 'Palm Trading LLC', country: 'AE', registration: 'CN-1284739', tax: '100428374900003', address: 'Office 12, Bay Tower', city: 'Dubai' };

let site, admin, plan, big;
const people = {};
const as = (name, more) => (people[name] ??= site.member(name, more));
const open = (name, body) => site.ask('POST', ALL, { as: as(name), body: { ...FIRM, ...body } });
const page = async (name, id) => site.ask('GET', `${ALL}/${id}`, { as: as(name) });
const lines = (name, id, body) => site.ask('POST', `${ALL}/${id}/lines`, { as: as(name), body });
const team = (name, id, body) => site.ask('POST', `${ALL}/${id}/people`, { as: as(name), body });
const mine = async (name) => (await site.ask('GET', '/api/telebey/sims', { as: as(name) })).json.items;
const notices = async (name) => (await site.ask('GET', '/api/telebey/notices', { as: as(name) })).json.items.map((n) => n.kind);
const boss = (body) => site.ask('POST', `${ALL}/admin`, { as: admin, body });
const stock = (n, from, simType) => site.ask('POST', '/api/telebey/sims', {
  as: admin,
  body: { simType, csv: 'iccid,imsi,activationcode\n' + Array.from({ length: n }, (_, i) => `8997155000001${String(from + i).padStart(5, '0')},90171${String(from + i).padStart(10, '0')},${simType === 'esim' ? LPA(from + i) : ''}`).join('\n') }
});
const pay = (id) => site.ask('PATCH', `/api/telebey/orders/${id}`, { as: admin, body: { status: 'paid' } });

let palm;
before(async () => {
  site = await openSite();
  admin = site.admin();
  as('omar', { email: 'omar@palmtrading.ae' });
  as('noor', { email: 'noor@palmtrading.ae' });
  as('zain', { email: 'zain@gmail.com' });
  [plan, big] = (await site.ask('GET', '/api/telebey/plans')).json.items;
});
after(() => site?.close());

test('what can’t be right is refused at once, and says what to change', async () => {
  const LICENCE = 'That licence number isn’t right. Copy it from your trade licence.';
  const wrong = [
    [{ name: '7' }, 'Fill in the name of your company, as it is on the licence.'],
    [{ name: 'Win at https://bad.example' }, 'Fill in the name of your company, as it is on the licence.'],
    [{ registration: '11111111' }, LICENCE],
    [{ registration: '1234567' }, LICENCE],
    [{ registration: 'none' }, LICENCE],
    [{ tax: '200428374900003' }, 'That isn’t a tax number from the Emirates. It has 15 digits and starts with a 1.'],
    [{ tax: '10042837490000' }, 'That isn’t a tax number from the Emirates. It has 15 digits and starts with a 1.'],
    [{ country: 'SA', tax: '300428374900003' }, 'We can’t open company accounts in that country yet.'],
    [{ address: '', city: 'Dubai' }, 'Fill in the address and the city of your company.']
  ];
  for (const [body, error] of wrong) {
    const r = await open('omar', body);
    assert.deepEqual([r.status, r.json.error], [400, error]);
  }
  assert.deepEqual((await site.ask('GET', ALL, { as: as('omar') })).json.items, []);
  assert.equal((await site.ask('POST', ALL, { body: FIRM })).status, 401);
  assert.equal((await site.ask('POST', `${ALL}?geo_test=NL`, { as: as('omar'), body: FIRM, headers: { 'x-geo-test': 'NL' } })).status, 403);
});

test('a company that is right can start at once', async () => {
  const r = await open('omar');
  assert.deepEqual([r.status, r.json.company.state], [201, 'approved'], r.text);
  palm = r.json.company.id;
  // Without email on this server nobody can prove that an address is theirs, so it starts small.
  assert.equal(r.json.company.max, 5);
  assert.equal((await open('omar')).json.company.id, palm, 'signing up twice is one company');
});

test('the same licence again: a person looks first, and it can’t order until then', async () => {
  const r = await open('zain', { name: 'Palm Trading', registration: 'cn 1284739' });
  assert.deepEqual([r.json.company.state, r.json.company.reason], ['check', 'double']);
  const second = r.json.company.id;
  assert.ok(!r.text.includes('omar'));
  const order = await lines('zain', second, { action: 'order', rows: [{ planId: plan.id }], simType: 'esim', totalCents: plan.priceCents });
  assert.equal(order.json.error, 'We’re still looking at your company. You’ll hear from us.');
  const list = (await site.ask('GET', `${ALL}/admin`, { as: admin })).json;
  assert.deepEqual(list.items.find((b) => b.id === second).twins, [{ id: palm, name: 'Palm Trading LLC' }]);
  assert.equal((await boss({ action: 'refuse', id: second })).status, 200);
  assert.deepEqual(await notices('zain'), ['companyNo']);
  assert.equal((await boss({ action: 'approve', id: second })).status, 200);
  assert.equal((await lines('zain', second, { action: 'order', rows: [], simType: 'esim' })).json.error, 'Add at least one line.');
});

test('nobody gets into the company of somebody else', async () => {
  const no = 'That company isn’t on your account.';
  assert.deepEqual([(await page('zain', palm)).status, (await page('zain', palm)).json.error], [404, no]);
  assert.equal((await page('zain', 'biz-nothing')).json.error, no);
  for (const [path, method, body] of [
    [`${ALL}/${palm}`, 'PATCH', { name: 'Mine now' }], [`${ALL}/${palm}`, 'DELETE'],
    [`${ALL}/${palm}/people`, 'POST', { action: 'add', email: 'zain@gmail.com', role: 'manager' }], [`${ALL}/${palm}/people`, 'POST', { action: 'remove', email: 'omar@palmtrading.ae' }],
    [`${ALL}/${palm}/lines`, 'POST', { action: 'order', rows: [{ planId: plan.id }], simType: 'esim', totalCents: plan.priceCents }],
    [`${ALL}/${palm}/lines`, 'POST', { action: 'hand', simId: 'x', email: 'zain@gmail.com' }], [`${ALL}/${palm}/lines`, 'POST', { action: 'block', simId: 'x' }]
  ]) {
    const r = await site.ask(method, path, { as: as('zain'), body });
    assert.deepEqual([r.status, r.json.error], [409, no], `${method} ${path}`);
    assert.equal((await site.ask(method, path, { body })).status, 401);
  }
  for (const who of [undefined, as('omar')]) {
    assert.equal((await site.ask('GET', `${ALL}/admin`, { as: who })).status, 401);
    assert.equal((await site.ask('POST', `${ALL}/admin`, { as: who, body: { action: 'approve', id: palm } })).status, 401);
  }
});

let order;
test('lines for a team: one order, one price, and not more than the company can have', async () => {
  const rows = [{ email: 'Sara@PalmTrading.ae', name: 'Sara', planId: plan.id }, { email: 'tariq@palmtrading.ae', name: 'Tariq', planId: big.id }, { planId: plan.id }];
  const total = plan.priceCents * 2 + big.priceCents;
  const body = { action: 'order', rows, simType: 'esim', cart: 'form-1', totalCents: total };
  assert.equal((await lines('omar', palm, { ...body, totalCents: 1 })).json.error, 'A price has changed. Check the new total and order again.');
  assert.equal((await lines('omar', palm, { ...body, rows: [{ email: 'not an address', planId: plan.id }] })).json.error, '“not an address” isn’t a full email address.');
  const six = await lines('omar', palm, { ...body, rows: Array(6).fill({ planId: plan.id }), totalCents: plan.priceCents * 6 });
  assert.equal(six.json.error, 'Your company can have 5 lines. There’s room for 5 more. Message us if you need more.');
  const [a, b] = await Promise.all([lines('omar', palm, body), lines('omar', palm, body)]);
  assert.deepEqual([a.status, a.json.order.id], [201, b.json.order.id], a.text);
  order = a.json.order;
  assert.equal(order.totalCents, total);
  assert.equal((await page('omar', palm)).json.used, 3);
  // Unpaid lines count too, or somebody could order without end.
  assert.match((await lines('omar', palm, { ...body, cart: 'form-2' })).json.error, /There’s room for 2 more/);
});

test('once it is paid everybody has their own line, and only their own', async () => {
  await stock(4, 0, 'esim');
  assert.equal((await pay(order.id)).status, 200);
  assert.deepEqual(await mine('sara'), [], 'sara@example.com is somebody else');
  as('sara2', { email: 'sara@palmtrading.ae' });
  as('tariq', { email: 'tariq@palmtrading.ae' });
  const [hers] = await mine('sara2');
  assert.deepEqual([(await mine('sara2')).length, hers.planName, hers.status], [1, plan.name, 'assigned']);
  assert.match(hers.activationCode, /^LPA:1\$/);
  assert.deepEqual((await mine('tariq')).map((s) => s.planName), [big.name]);
  assert.deepEqual(await mine('omar'), [], 'whoever orders doesn’t get the lines of the others');
  assert.deepEqual(await notices('sara2'), ['companyLine']);
  const { lines: all, people: list, used } = (await page('omar', palm)).json;
  assert.equal(used, 3);
  assert.deepEqual(all.map((l) => l.person?.name ?? '').sort(), ['', 'Sara', 'Tariq']);
  assert.deepEqual(list.map((p) => [p.email, p.role, p.joined, p.lines]), [
    ['omar@palmtrading.ae', 'owner', true, 0], ['sara@palmtrading.ae', 'member', true, 1], ['tariq@palmtrading.ae', 'member', true, 1]
  ]);
  // A code installs the line, so whoever runs the company doesn't get those of others.
  assert.ok(!(await page('omar', palm)).text.includes('LPA:1$'));
  // The order itself doesn't have to know any more who got what.
  assert.ok(!(await site.ask('GET', '/api/telebey/orders', { as: as('omar') })).text.includes('tariq@palmtrading.ae'));
});

test('somebody with a line of the company sees nothing else of it, and can’t pay for it', async () => {
  const mineIs = (await site.ask('GET', ALL, { as: as('sara2') })).json.items;
  assert.deepEqual(mineIs.map((c) => [c.id, c.role]), [[palm, 'member']]);
  assert.equal((await page('sara2', palm)).status, 404);
  assert.equal((await team('sara2', palm, { action: 'add', email: 'x@y.ae', role: 'member' })).status, 409);
  const [line] = await mine('sara2');
  assert.deepEqual(line.payer, { name: 'Palm Trading LLC', mine: false });
  const runs = async (name) => (await site.ask('GET', '/api/telebey/profile', { as: as(name) })).json.profile.runsCompany;
  assert.deepEqual([await runs('omar'), await runs('sara2')], [true, false]);
  await site.ask('PATCH', `/api/telebey/sims/${line.id}`, { as: admin, body: { action: 'switch-on' } });
  const buy = await site.ask('POST', '/api/telebey/plans/buy', { as: as('sara2'), body: { planId: plan.id, simId: line.id } });
  assert.deepEqual([buy.status, buy.json.error], [409, 'Your company pays for this line. Ask them for more data.']);
  for (let i = 0; i < 3; i++) assert.equal((await site.ask('POST', '/api/telebey/sims/ask', { as: as('sara2'), body: { simId: line.id } })).status, 200);
  assert.deepEqual((await notices('omar')).filter((k) => k === 'companyAsk'), ['companyAsk'], 'once a day is enough');
  assert.equal((await site.ask('POST', '/api/telebey/sims/ask', { as: as('zain'), body: { simId: line.id } })).status, 404);
});

test('renewing many lines is one payment, and only for lines of the company', async () => {
  const { lines: all } = (await page('omar', palm)).json;
  for (const l of all) if (l.status === 'assigned') await site.ask('PATCH', `/api/telebey/sims/${l.id}`, { as: admin, body: { action: 'switch-on' } });
  const simIds = all.map((l) => l.id);
  const r = await lines('omar', palm, { action: 'renew', simIds, planId: big.id });
  assert.deepEqual([r.status, r.json.order.totalCents, r.json.order.items.length], [201, big.priceCents * 3, 3], r.text);
  assert.equal((await lines('omar', palm, { action: 'renew', simIds: [...simIds].reverse(), planId: big.id })).json.order.id, r.json.order.id);
  assert.equal((await lines('zain', (await site.ask('GET', ALL, { as: as('zain') })).json.items[0].id, { action: 'renew', simIds, planId: big.id })).json.error, 'That line isn’t on your account.');
  await pay(r.json.order.id);
  const after = (await page('omar', palm)).json.lines;
  assert.ok(after.every((l) => l.planName === big.name && Date.parse(l.expiresAt) > Date.now() + 55 * 86_400_000), JSON.stringify(after.map((l) => [l.planName, l.expiresAt])));
});

test('managers can do the work, and only the owner says who they are', async () => {
  assert.equal((await team('omar', palm, { action: 'add', email: 'noor@palmtrading.ae', name: 'Noor', role: 'manager' })).status, 200);
  assert.deepEqual(await notices('noor'), ['companyManager']);
  assert.equal((await page('noor', palm)).json.role, 'manager');
  const no = 'Only the owner of the company can change this.';
  assert.equal((await team('noor', palm, { action: 'add', email: 'friend@gmail.com', role: 'manager' })).json.error, no);
  assert.equal((await team('noor', palm, { action: 'change', email: 'noor@palmtrading.ae', role: 'owner' })).json.error, no);
  assert.equal((await team('noor', palm, { action: 'remove', email: 'omar@palmtrading.ae' })).json.error, no);
  assert.equal((await site.ask('PATCH', `${ALL}/${palm}`, { as: as('noor'), body: { name: 'Noor Trading' } })).json.error, no);
  assert.equal((await team('omar', palm, { action: 'change', email: 'omar@palmtrading.ae', role: 'member' })).json.error, 'A company needs an owner. Make somebody else the owner first.');
  assert.equal((await team('noor', palm, { action: 'add', email: 'ali@palmtrading.ae', name: 'Ali' })).status, 200);
});

test('a plastic SIM can go to somebody else, and takes nothing of the one before along', async () => {
  const total = plan.priceCents + 500;
  const shipping = { name: 'Omar', phone: '+971501234567', address: 'Office 12, Bay Tower', city: 'Dubai', postcode: '', country: 'United Arab Emirates' };
  assert.equal((await lines('noor', palm, { action: 'order', rows: [{ email: 'ali@palmtrading.ae', planId: plan.id }], simType: 'physical', totalCents: total })).json.error, 'Enter the name for delivery.');
  const { json } = await lines('noor', palm, { action: 'order', rows: [{ email: 'ali@palmtrading.ae', planId: plan.id }], simType: 'physical', shipping, totalCents: total });
  await stock(1, 50, 'physical');
  await pay(json.order.id);
  as('ali', { email: 'ali@palmtrading.ae' });
  const [line] = await mine('ali');
  await site.ask('PATCH', `/api/telebey/sims/${line.id}`, { as: admin, body: { action: 'switch-on' } });
  await site.ask('PATCH', `/api/telebey/sims/${line.id}`, { as: admin, body: { action: 'edit', dataUsedMb: 900 } });
  const used = async (name) => (await site.ask('GET', '/api/telebey/usage', { as: as(name) })).json.items.filter((u) => u.simId === line.id).length;
  assert.equal(await used('ali'), 1);
  assert.equal((await lines('noor', palm, { action: 'hand', simId: line.id, email: 'tariq@palmtrading.ae' })).status, 200);
  assert.deepEqual(await mine('ali'), []);
  assert.deepEqual((await mine('tariq')).map((s) => s.id).includes(line.id), true);
  assert.equal(await used('tariq'), 0);
  const esim = (await page('omar', palm)).json.lines.find((l) => l.simType === 'esim' && l.person?.name === 'Sara');
  assert.match((await lines('omar', palm, { action: 'hand', simId: esim.id, email: 'ali@palmtrading.ae' })).json.error, /already in a phone/);
  // The page knows it beforehand, so nobody is offered something that can't be done.
  const now = (await page('omar', palm)).json;
  assert.equal(now.lines.find((l) => l.id === esim.id).inPhone, true);
  assert.equal(now.lines.find((l) => l.id === line.id).inPhone, false);
  assert.equal(now.people.find((p) => p.email === 'tariq@palmtrading.ae').free, 1);
  assert.equal(now.people.find((p) => p.name === 'Sara').free, 0);
});

test('somebody leaves: their line stops, or stays with the company', async () => {
  assert.equal((await team('noor', palm, { action: 'remove', email: 'sara@palmtrading.ae', lines: 'block' })).status, 200);
  assert.deepEqual(await mine('sara2'), []);
  const { lines: all, people: list } = (await page('omar', palm)).json;
  assert.ok(!list.some((p) => p.email === 'sara@palmtrading.ae'));
  assert.equal(all.filter((l) => l.status === 'blocked').length, 1);
  assert.equal((await team('noor', palm, { action: 'remove', email: 'tariq@palmtrading.ae', lines: 'keep' })).status, 200);
  assert.deepEqual(await mine('tariq'), []);
  assert.equal((await page('omar', palm)).json.lines.filter((l) => l.status === 'active' && !l.person).length, 3);
  // A lost one can be blocked by whoever runs the company.
  const lost = (await page('omar', palm)).json.lines.find((l) => l.status === 'active' && l.simType === 'esim');
  assert.equal((await lines('omar', palm, { action: 'block', simId: lost.id })).status, 200);
  assert.equal((await page('omar', palm)).json.lines.find((l) => l.id === lost.id).status, 'blocked');
});

test('everybody who runs the company can open its invoices, and they carry its name', async () => {
  const bill = async (name) => site.ask('GET', `/en/billing/${order.id}`, { as: as(name) });
  const seen = await bill('noor');
  assert.equal(seen.status, 200);
  assert.ok(seen.text.includes('Palm Trading LLC') && seen.text.includes('100428374900003'));
  assert.equal((await bill('zain')).status, 404);
  assert.equal((await bill('ali')).status, 404);
});

test('an office can have HomeNet on the company’s account', async () => {
  const home = '/api/telebey/homenet';
  await site.ask('POST', `${home}/admin`, { as: admin, body: { action: 'area', country: 'AE', city: 'Dubai', name: 'Business Bay', status: 'open' } });
  await site.ask('POST', '/api/telebey/plans', { as: admin, body: { id: 'home-1', name: 'HomeNet', kind: 'homenet', priceCents: 4900, dataLimitMb: -1, validityDays: 30 } });
  const where = { businessId: palm, kind: 'office', city: 'Dubai', area: 'Business Bay', building: 'Bay Tower', unit: '12' };
  assert.equal((await site.ask('POST', home, { as: as('zain'), body: where })).json.error, 'That company isn’t on your account.');
  const r = await site.ask('POST', home, { as: as('noor'), body: where });
  assert.equal(r.json.home?.state, 'approved', r.text);
  assert.equal((await site.ask('GET', home, { as: as('omar') })).json.homes.length, 1, 'the owner sees it too');
  assert.equal((await site.ask('GET', home, { as: as('ali') })).json.homes.length, 0);

  // One manager orders, and whoever else runs the company can renew. Nobody else can.
  await stock(1, 70, 'physical');
  const bought = await site.ask('POST', `${home}/order`, { as: as('noor'), body: { homeId: r.json.home.id, planId: 'home-1', name: 'Noor', phone: '+971501234567', totalCents: 5400 } });
  await pay(bought.json.order.id);
  const office = async (name) => (await site.ask('GET', home, { as: as(name) })).json.homes[0].line;
  await site.ask('PATCH', `/api/telebey/sims/${(await office('omar')).id}`, { as: admin, body: { action: 'switch-on' } });
  const buy = (name, simId) => site.ask('POST', '/api/telebey/plans/buy', { as: as(name), body: { planId: 'home-1', simId } });
  const { id, status } = await office('omar');
  assert.equal(status, 'active');
  assert.deepEqual((await mine('omar')).filter((s) => s.id === id), [], 'the line isn’t on the owner’s own account');
  const again = await buy('omar', id);
  assert.deepEqual([again.status, again.json.order?.totalCents, again.json.order?.businessId], [201, 4900, palm], again.text);
  for (const other of ['ali', 'zain']) assert.equal((await buy(other, id)).status, 404);
  assert.equal((await page('omar', palm)).json.people.find((p) => p.email === 'noor@palmtrading.ae').free, 0, 'a line at an address can’t go to a person');
  assert.equal((await site.ask('POST', `/api/telebey/orders/${again.json.order.id}/cancel`, { as: as('omar') })).status, 200);
});

test('Admin can stop a company, and gives one more room', async () => {
  assert.equal((await boss({ action: 'save', id: palm, maxByHand: 200, note: 'Big team' })).status, 200);
  assert.equal((await page('omar', palm)).json.max, 200);
  const running = async () => (await page('omar', palm)).json.lines.filter((l) => l.status === 'active').length;
  const before = await running();
  assert.ok(!(await page('omar', palm)).text.includes('Big team'), 'our notes stay ours');
  await boss({ action: 'stop', id: palm });
  assert.equal((await lines('omar', palm, { action: 'order', rows: [{ planId: plan.id }], simType: 'esim', totalCents: plan.priceCents })).json.error, 'Your company account isn’t open, so it can’t order.');
  assert.ok(before > 0);
  assert.equal(await running(), before, 'the lines keep working');
  await boss({ action: 'approve', id: palm });
  assert.equal((await boss({ action: 'rules', businessLinesFree: 9 })).json.rules.businessLinesFree, 9);
});

test('the only owner can’t be deleted while there are lines, and a team member can, without the line stopping', async () => {
  const gone = (email) => site.ask('DELETE', `/api/telebey/customers?email=${encodeURIComponent(email)}`, { as: admin });
  assert.match((await gone('omar@palmtrading.ae')).json.error, /Nobody else owns Palm Trading LLC/);
  const spare = (await page('omar', palm)).json.lines.find((l) => l.simType === 'physical' && l.status === 'active' && !l.place);
  await lines('omar', palm, { action: 'hand', simId: spare.id, email: 'ali@palmtrading.ae' });
  assert.equal((await mine('ali')).length, 1);
  assert.equal((await gone('ali@palmtrading.ae')).status, 200);
  const now = (await page('omar', palm)).json;
  assert.deepEqual([now.lines.find((l) => l.id === spare.id).status, now.lines.find((l) => l.id === spare.id).person], ['active', null]);
  assert.ok(!JSON.stringify(now).includes('ali@palmtrading.ae'));
  await team('omar', palm, { action: 'change', email: 'noor@palmtrading.ae', role: 'owner' });
  assert.equal((await gone('omar@palmtrading.ae')).status, 200);
  const after = await page('noor', palm);
  assert.deepEqual([after.json.role, after.json.lines.length], ['owner', now.lines.length], 'the company goes on without them');
  assert.ok(!after.text.includes('omar@palmtrading.ae'));
});
