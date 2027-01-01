// What goes to Slack and who may do something there, against a stand-in for Slack.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, test } from 'node:test';
import { authentic, signInWith } from './kit/authentic.mjs';
import { openSite, until, wait } from './kit/site.mjs';
import { fakeSlack } from './kit/slack.mjs';

const SECRET = 'test_slack_signing_secret_0123456789abcdef';
const CHANNELS = {
  TEST: 'C0TEST', SALES: 'C0SALES', FINANCE: 'C0FINANCE', SIM_ESIM_OPERATIONS: 'C0SIM', NETWORK_INCIDENTS: 'C0NETWORK', CUSTOMER_SUPPORT: 'C0SUPPORT',
  INCIDENTS: 'C0INCIDENTS', EXECUTIVE: 'C0EXEC', COMPANY_GENERAL: 'C0GENERAL', ENGINEERING: 'C0ENG', DEVOPS: 'C0OPS', COMPANY_KPIS: 'C0KPIS'
};
const SHIPPING = { name: 'Amal Haddad', phone: '+971 50 123 4567', address: 'Palm Street 5', city: 'Dubai', country: 'AE' };

let slack, app, site, admin, amal, ben;
before(async () => {
  [slack, app] = await Promise.all([fakeSlack(), authentic()]);
  site = await openSite({
    env: {
      ...app.env, SLACK_API_BASE: slack.api, SLACK_SIGNING_SECRET: SECRET, SLACK_BOT_TOKEN: 'xoxb-test', SLACK_APP_TOKEN: 'xapp-test', SLACK_ALLOWED_USERS: 'U0BOSS1, U0BOSS2',
      ADMIN_ORIGIN: 'https://admin.example.com', ...Object.fromEntries(Object.entries(CHANNELS).map(([k, id]) => [`SLACK_CHANNEL_${k}`, id]))
    }
  });
  admin = site.admin();
  amal = await signInWith(app, site, 'amal', 'amal@example.com', { 'x-geo-test': 'AE' });
  ben = site.member('ben', { email: 'ben@example.com' });
});
after(async () => {
  try { await site?.close(); } finally {
    slack?.stop();
    app?.stop();
  }
});

const asAdmin = async (body) => site.ask(body ? 'POST' : 'GET', '/api/telebey/slack', { as: admin, body });
/** What the bots sent about something, by channel. */
const posts = (about) => slack.posts.filter((p) => p.raw.includes(about));
const arrived = (about, n = 1) => until(() => posts(about).length >= n && posts(about));
const signed = (raw, time = Math.floor(Date.now() / 1000)) => ({
  'content-type': 'application/x-www-form-urlencoded', 'x-slack-request-timestamp': String(time),
  'x-slack-signature': `v0=${createHmac('sha256', SECRET).update(`v0:${time}:${raw}`).digest('hex')}`
});
let presses = 0;
/** Somebody presses a button under a message. Gives back what Slack is told about it. */
async function press(post, action, user) {
  const to = `press${++presses}`;
  const { value } = post.blocks.find((b) => b.type === 'actions').elements.find((e) => e.action_id === `telebey_${action}`);
  const raw = new URLSearchParams({
    payload: JSON.stringify({ type: 'block_actions', user, actions: [{ action_id: `telebey_${action}`, value }], message: { blocks: post.blocks }, response_url: `${slack.url}/answer/${to}` })
  }).toString();
  const res = await site.ask('POST', '/api/slack/interactions', { raw, headers: signed(raw) });
  assert.equal(res.status, 200, res.text);
  return until(() => slack.answers.find((a) => a.to === to));
}
const command = async (text, user = 'U0BOSS1') => {
  const raw = new URLSearchParams({ command: '/telebey', text, user_id: user, user_name: 'someone', response_url: `${slack.url}/answer/command`, nonce: String(Math.random()) }).toString();
  return (await site.ask('POST', '/api/slack/commands', { raw, headers: signed(raw) })).json;
};
/** Everything in the tables of Slack, to look for things that shouldn't be there. */
const kept = () => JSON.stringify(['events', 'approvals'].map((t) => site.db().prepare(`SELECT * FROM telebey_slack_${t}`).all()));
const order = async (as) => {
  const product = (await site.ask('GET', '/api/telebey/products', { as: admin })).json.items.find((p) => p.stock > 0) ?? (await stocked());
  const r = await site.ask('POST', '/api/telebey/orders', { as, body: { items: [{ id: product.id, quantity: 1 }], simType: 'physical', shipping: SHIPPING }, headers: { 'x-geo-test': 'AE' } });
  assert.equal(r.status, 201, r.text);
  return r.json.order;
};
const stocked = async () => (await site.ask('PATCH', '/api/telebey/products/prod_3', { as: admin, body: { stock: 50 } })).json.item;

test('a new customer: only that somebody came, and from which country', async () => {
  const [post] = await arrived('customer signup');
  assert.equal(post.channel, CHANNELS.COMPANY_GENERAL);
  assert.match(post.text, /^New Telebey customer signup from United Arab Emirates$/);
  assert.doesNotMatch(post.raw, /amal/i);
  // Signing in again, or on another phone, isn't a new customer.
  await signInWith(app, site, 'amal', 'amal@example.com', { 'x-geo-test': 'AE' });
  // Nor is somebody whose sign-ins are gone from the list but who has settings here.
  site.db().prepare("INSERT INTO telebey_user_profiles (user_id, display_name, email, updated_at) VALUES ('authentic:old', 'Old', 'old@example.com', '2020-01-01')").run();
  await signInWith(app, site, 'old', 'old@example.com', { 'x-geo-test': 'AE' });
  await signInWith(app, site, 'cas', 'cas@example.com');
  await arrived('customer signup', 2);
  await wait(200);
  assert.equal(posts('customer signup').length, 2);
});

test('an order goes to sales and finance without who it is for', async () => {
  const o = await order(amal);
  const sent = await arrived(o.id, 2);
  assert.deepEqual(sent.map((p) => p.channel).sort(), [CHANNELS.FINANCE, CHANNELS.SALES]);
  for (const p of sent) {
    assert.doesNotMatch(p.raw, /amal|haddad|palm street|example\.com\/telebey.*@|4567/i);
    assert.ok(p.raw.includes(`https://admin.example.com/telebey/orders?find=${o.id}`), 'with the way to it in Admin');
    assert.ok(p.raw.includes('telebey_approve'));
    assert.deepEqual([p.link_names, p.unfurl_links, p.unfurl_media, p.mrkdwn, p.parse], [false, false, false, false, 'none']);
  }
  assert.doesNotMatch(kept(), /amal|haddad|@/i);
});

test('what a customer types can’t call anybody, and says as little as possible about who they are', async () => {
  const r = await site.ask('POST', '/api/telebey/messages', {
    as: ben,
    body: {
      kind: 'support', name: 'Ben <!channel>', email: 'ben@example.com', subject: '<!everyone> *look* ben@example.com',
      message: 'Click <https://evil.example|here> <@U0BOSS1>. Call me on +971 (50) 123-45 67 or ٠٥٠١٢٣٤٥٦٧. SIM 8997155000001234567, code LPA:1$smdp.example.com$AB-12-CD, order TB-MJQ2XK1A-0F3C since 2026-12-29.'
    }
  });
  assert.equal(r.status, 201, r.text);
  const [post] = await arrived(r.json.item.id);
  assert.equal(posts(r.json.item.id).length, 1);
  assert.equal(post.channel, CHANNELS.CUSTOMER_SUPPORT);
  assert.doesNotMatch(post.raw, /<!|<@|<https:\/\/evil/);
  assert.doesNotMatch(post.raw, /ben@|123-45|٠٥٠١٢٣|89971550|smdp|Ben /);
  const own = post.blocks.find((b) => b.text?.text.includes('Click'));
  assert.equal(own.text.type, 'plain_text');
  assert.equal(own.text.emoji, false);
  assert.match(own.text.text, /…4567.*…٤٥٦٧.*…4567.*TB-MJQ2XK1A-0F3C since 2026-12-29/s);
  assert.doesNotMatch(post.text, /look/, 'the notification has none of it');
  assert.doesNotMatch(kept(), /look|evil|ben@/, 'and we don’t keep it twice');
});

test('only the people on the list decide, and only the first one counts', async () => {
  const o = await order(amal);
  const [one, two] = await arrived(o.id, 2);
  const no = await press(one, 'approve', { id: 'U0GUEST', username: 'U0BOSS1' });
  assert.equal(no.replace_original, false);
  assert.equal(no.response_type, 'ephemeral');
  assert.match(no.text, /U0GUEST to SLACK_ALLOWED_USERS/);
  const state = async () => (await asAdmin()).json.approvals.find((a) => a.targetId === o.id);
  assert.equal((await state()).status, 'pending');

  const yes = await press(one, 'reject', { id: 'U0BOSS1', username: 'boss <!here>' });
  assert.equal(yes.replace_original, true);
  assert.ok(!yes.blocks.some((b) => b.type === 'actions'), 'the buttons are gone');
  assert.equal(yes.blocks.length, one.blocks.length, 'the rest of the message stays, with who decided under it');
  assert.match(yes.text, /^Rejected by boss here \(U0BOSS1\) at .* UTC\. No automated action was taken\.$/);

  const late = await press(two, 'approve', { id: 'U0BOSS2', username: 'second' });
  assert.equal(late.replace_original, true);
  assert.match(late.text, /already rejected by boss here \(U0BOSS1\)/);
  const inAdmin = await asAdmin({ action: 'approve', approvalId: (await state()).id });
  assert.equal(inAdmin.status, 409);
  assert.match(inAdmin.json.error, /already rejected by boss here/);
  assert.equal((await state()).status, 'rejected');
  assert.equal(site.db().prepare("SELECT actor FROM telebey_audit_logs WHERE action = 'SLACK_REJECTED' AND target = ?").get(o.id).actor, 'slack: boss here (U0BOSS1)');
});

test('a request of Slack works once', async () => {
  const raw = new URLSearchParams({ command: '/telebey', text: 'help', user_id: 'U0GUEST' }).toString();
  const headers = signed(raw);
  assert.equal((await site.ask('POST', '/api/slack/commands', { raw, headers })).status, 200);
  assert.equal((await site.ask('POST', '/api/slack/commands', { raw, headers })).status, 401);
  const old = signed(raw, Math.floor(Date.now() / 1000) - 400);
  assert.equal((await site.ask('POST', '/api/slack/commands', { raw, headers: old })).status, 401);
});

test('/telebey: help for everybody, the numbers only for who is on the list', async () => {
  assert.match((await command('', 'U0GUEST')).text, /Telebey Central AI/);
  for (const text of ['status', 'kpis', 'kpis post', 'provider', 'approvals', 'incident the shop burns']) {
    const r = await command(text, 'U0GUEST');
    assert.match(r.text, /can’t do this in Slack yet/, text);
    assert.equal(r.blocks, undefined);
  }
  assert.equal(posts('the shop burns').length, 0);
  assert.match((await command('status')).text, /Telebey Status: \d+ orders/);
  assert.match((await command('approvals')).text, /Pending human approvals/);
  assert.match((await command('incident the shop burns <!channel>')).text, /routed to #incidents and #executive-management/);
  assert.deepEqual((await arrived('the shop burns', 2)).map((p) => p.channel).sort(), [CHANNELS.EXECUTIVE, CHANNELS.INCIDENTS]);
  assert.doesNotMatch(posts('the shop burns')[0].raw, /<!channel/);
});

test('the numbers are the same as on the Statistics page', async () => {
  const paid = await order(ben);
  await order(amal);
  await site.ask('PATCH', `/api/telebey/orders/${paid.id}`, { as: admin, body: { status: 'paid' } });
  const [{ json: s }, { json: { kpi } }, { json: orders }, { json: customers }] = await Promise.all([
    site.ask('GET', '/api/telebey/statistics', { as: admin }), asAdmin(), site.ask('GET', '/api/telebey/orders?all=1', { as: admin }), site.ask('GET', '/api/telebey/customers', { as: admin })
  ]);
  assert.ok(kpi.revenueTotalCents > 0);
  assert.equal(kpi.revenueTotalCents, s.revenueCents);
  assert.equal(kpi.revenueLast24hCents, s.revenueCents);
  assert.equal(kpi.paidOrdersLast24h, 1);
  assert.equal(kpi.ordersTotal, orders.items.length);
  assert.equal(kpi.customers, customers.items.length);
  assert.equal(kpi.activeEsims, s.activeEsims);
  const day = await asAdmin({ action: 'daily_kpi' });
  assert.equal(day.status, 200, day.text);
  assert.ok((await arrived('Daily Telebey KPIs'))[0].raw.includes(`${kpi.ordersLast24h} orders (24h)`));
});

test('a refused card is told once, and a payment page that ran out isn’t', async () => {
  const o = await order(ben);
  const hook = async (type, object) => {
    const raw = JSON.stringify({ type, data: { object } });
    const t = Math.floor(Date.now() / 1000);
    const r = await site.ask('POST', '/api/payments/stripe', { raw, headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${createHmac('sha256', 'whsec_test').update(`${t}.${raw}`).digest('hex')}` } });
    assert.equal(r.status, 200, r.text);
  };
  await hook('checkout.session.expired', { id: 'cs_9', metadata: { order_id: o.id }, amount_total: 700, currency: 'usd' });
  for (let n = 0; n < 3; n++) {
    await hook('payment_intent.payment_failed', { id: 'pi_9', metadata: { order_id: o.id }, amount: 700, currency: 'usd', receipt_email: 'ben@example.com', last_payment_error: { message: 'Card of ben@example.com was declined.' } });
  }
  const failed = await until(() => posts(o.id).filter((p) => p.text.startsWith('Payment failed')).length && posts(o.id).filter((p) => p.text.startsWith('Payment failed')));
  await wait(200);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].channel, CHANNELS.FINANCE);
  assert.match(failed[0].raw, /Card of …@… was declined/);
  assert.doesNotMatch(failed[0].raw, /ben@/);
});

test('a customer who can’t switch on a SIM that isn’t theirs is no news', async () => {
  const before = slack.posts.length;
  const r = await site.ask('POST', '/api/telebey/sims/activate', { as: ben, body: { iccid: '8997155000009999999' } });
  assert.equal(r.status, 400);
  await wait(200);
  assert.equal(slack.posts.length, before);
});

test('somebody who sends a lot doesn’t fill the channel', async () => {
  const mine = () => slack.posts.filter((p) => p.channel === CHANNELS.CUSTOMER_SUPPORT);
  for (let n = 0; n < 45; n++) await site.ask('POST', '/api/telebey/messages', { body: { kind: 'support', name: 'Bot', email: 'bot@example.com', subject: 'Buy this', message: `Number ${n}` } });
  await until(() => mine().length >= 40);
  await wait(300);
  assert.equal(mine().length, 40);
  assert.match(mine().at(-1).raw, /That makes 40 of these within an hour/);
  const { json } = await site.ask('GET', '/api/telebey/messages', { as: admin });
  assert.ok(json.items.filter((m) => m.name === 'Bot').length >= 45, 'Admin has them all');
});

test('when Slack says wait, it is tried again', async () => {
  slack.busy = 1;
  const r = await asAdmin({ action: 'test' });
  assert.equal(r.status, 200, r.text);
  assert.equal(slack.posts.at(-1).channel, CHANNELS.TEST);
  assert.match(slack.posts.at(-1).raw, /Connected from localhost/);
});

test('Socket Mode: the site answers over the line, and has a new one before Slack hangs up', async () => {
  const state = async () => (await asAdmin()).json.socketMode.find((b) => b.botId === 'central_ai');
  await until(async () => (await state()).connected);
  assert.equal(slack.connections.length, 1);
  const [line] = slack.connections;
  const heard = (id) => until(() => slack.heard.find((h) => h.envelope_id === id));

  line.send({ type: 'slash_commands', envelope_id: 'e1', payload: { command: '/telebey', text: 'status', user_id: 'U0BOSS1', user_name: 'boss', response_url: `${slack.url}/answer/e1` } });
  assert.match((await heard('e1')).payload.text, /Telebey Status/);
  line.send({ type: 'slash_commands', envelope_id: 'e2', payload: { command: '/telebey', text: 'status', user_id: 'U0GUEST', user_name: 'guest' } });
  assert.match((await heard('e2')).payload.text, /can’t do this in Slack yet/);

  const o = await order(ben);
  const [post] = await arrived(o.id, 2);
  const { value } = post.blocks.find((b) => b.type === 'actions').elements[0];
  line.send({ type: 'interactive', envelope_id: 'e3', payload: { type: 'block_actions', user: { id: 'U0BOSS2', username: 'second' }, actions: [{ action_id: 'telebey_escalate', value }], message: { blocks: post.blocks }, response_url: `${slack.url}/answer/e3` } });
  assert.equal((await heard('e3')).payload, undefined);
  assert.match((await until(() => slack.answers.find((a) => a.to === 'e3'))).text, /^Escalated by second \(U0BOSS2\)/);
  assert.equal((await until(() => slack.posts.filter((p) => p.raw.includes('Escalated finance item') && p.raw.includes(o.id)).length === 2 && slack.posts)).length > 0, true);

  line.send({ type: 'disconnect', reason: 'refresh_requested' });
  await until(() => slack.connections.length === 2 && !line.open);
  assert.equal((await state()).connected, true);
  slack.connections[1].send({ type: 'slash_commands', envelope_id: 'e4', payload: { command: '/telebey', text: 'kpis', user_id: 'U0BOSS1' } });
  assert.match((await heard('e4')).payload.text, /Verified KPIs/);
});

test('a deleted customer is gone from Slack too', async () => {
  const q = await site.ask('POST', '/api/telebey/messages', { as: site.member('dina', { email: 'dina@example.com' }), body: { kind: 'support', name: 'Dina', email: 'dina@example.com', subject: 'I am Dina Saleh', message: 'Greetings, Dina Saleh' } });
  const id = q.json.item.id;
  // The channel is full after the test above, so this one is put there by hand.
  await until(() => site.db().prepare('SELECT 1 FROM telebey_slack_approvals WHERE target_id = ?').get(id));
  site.db().prepare("INSERT INTO telebey_slack_events (id, bot_id, channel_key, event_type, ok, message, slack_ts, created_at, target, channel) VALUES ('mine', 'customer', 'customer-support', 'support.ticket', 1, '', '1800000999.000100', ?, ?, 'C0SUPPORT')")
    .run(new Date().toISOString(), id);
  const r = await site.ask('DELETE', '/api/telebey/customers?email=dina%40example.com', { as: admin });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(await until(() => slack.deleted.find((d) => d.ts === '1800000999.000100')), { channel: 'C0SUPPORT', ts: '1800000999.000100' });
  await until(() => !kept().includes(id));
  const all = site.db().prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().flatMap(({ name }) => site.db().prepare(`SELECT * FROM "${name}"`).all().map((row) => `${name} ${JSON.stringify(row)}`));
  assert.deepEqual(all.filter((row) => /\bdina|saleh/i.test(row)), []);
});
