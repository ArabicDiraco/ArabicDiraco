// Stands in for Zetexa, after its own documents: https://zetexa.com/openapi.json and https://zetexa.com/en/docs/api-reference.
// It answers with status 200 and `success: false` where Zetexa does, and refuses fields that aren't in those documents.
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const GULF = ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'];
export const EUROPE = ['GB', 'FR', 'DE', 'NL', 'ES', 'IT', 'CH', 'AT', 'BE', 'PT', 'GR', 'SE'];
const name = new Intl.DisplayNames('en', { type: 'region' });
const pack = (package_id, package_name, gb, validity, price, codes, more = {}) => ({
  package_id, package_name, data: `${gb.toFixed(1)} GB`, data_in_mb: gb * 1024, call: 0, call_in_seconds: 0, sms: 0, validity, coverage: '4G/5G', price, network: codes.length === 1 ? 'Etisalat' : null,
  status: true, fup_policy: null, countries: codes.map((c) => ({ countryname: name.of(c), countryiso2: c })), package_category: 1, region: '', ...more
});
const PACKS = () => [
  pack('z-uae-10', 'United Arab Emirates 30 Days 10 GB', 10, 30, 6.5, ['AE']),
  pack('z-uae-10-dear', 'United Arab Emirates 30 Days 10 GB Plus', 10, 30, '9.00', ['AE']),
  pack('z-uae-5', 'United Arab Emirates 30 Days 5 GB', 5, 30, '$ 4.00', ['AE']),
  pack('z-uae-1', 'United Arab Emirates 30 Days 1 GB', 1, 30, 1.2, ['AE']),
  pack('z-uae-voice', 'United Arab Emirates with calls', 10, 30, 1, ['AE'], { package_category: 2, call: 100 }),
  pack('z-uae-gone', 'United Arab Emirates old', 10, 30, 1, ['AE'], { status: false }),
  pack('z-sa-10', 'Saudi Arabia 30 Days 10 GB', 10, 30, 7, ['SA']),
  pack('z-gulf-15', 'Gulf 30 Days 15 GB', 15, 30, 12.25, GULF, { region: 'Middle East' }),
  // Works in one country less than the plan on the site.
  pack('z-gulf-15-cheap', 'Gulf Lite 30 Days 15 GB', 15, 30, 8, GULF.slice(0, 5), { region: 'Middle East' }),
  pack('z-europe-20', 'Europe 30 Days 20 GB', 20, 30, 11, [...EUROPE, 'PL', 'DK'], { region: 'Europe' })
];
const PER_MB = { B: 1_048_576, KB: 1024, MB: 1, GB: 1 / 1024 };
const ORDER = ['package_id', 'country', 'first_name', 'last_name', 'address', 'email', 'quantity', 'state', 'city', 'pincode', 'phone_number', 'reseller_orderid_name', 'reseller_orderid'];
const dollars = (cents) => (cents / 100).toFixed(2);
const cents = (price) => Math.round(Number(String(price).replace(/[^\d.]/g, '')) * 100);
/** Zetexa's times have no time zone. */
const plainTime = (time) => new Date(time).toISOString().slice(0, 19);

/** `account` is a digit in its SIM numbers, so no two accounts give the same. */
export function fakeZetexa(account = 0) {
  const zetexa = {
    login: { ZETEXA_ACCESS_TOKEN: 'zx-access', ZETEXA_EMAIL: 'partner@telebey.test', ZETEXA_PASSWORD: 'zx pass wörd' },
    secret: 'zx-reports',
    /** In cents. */
    wallet: 10_000,
    packages: PACKS(), orders: [], esims: new Map(), calls: [], strange: [], refunds: [], topups: [], signIns: 0,
    /** Answers every call with an error. */
    down: false,
    /** How many orders and top-ups work while the answer gets lost. */
    loseAnswer: 0,
    /** How many orders go wrong before anything happened. */
    broken: 0,
    /** Why it says no to orders, with status 200. */
    refuse: '',
    /** How many times an order still has no eSIM. */
    codeLater: 0,
    /** What else happens there while an order is on its way. */
    meanwhile: null,
    /** Gives this eSIM once more, the way a test account can. */
    repeat: '',
    /** Whether Order-Details shows our own number for the order. The documents don't say. */
    tellsOurs: false,
    /** What the counter counts in, and whether it counts what is left. The documents don't say. */
    unit: 'MB', counts: 'used',
    now: () => Date.now(),
    /** Its clock can be hours off from UTC. */
    zone: 0
  };
  const packOf = (id) => zetexa.packages.find((p) => p.package_id === id);
  const esim = (iccid) => zetexa.esims.get(iccid);
  zetexa.sold = () => zetexa.orders.map((o) => o.package_id);

  function make(what) {
    const order = { ...what, order_id: String(700_000 + zetexa.orders.length), created: zetexa.now(), iccid: zetexa.repeat || `89103${account}0000000${String(zetexa.esims.size + 1).padStart(6, '0')}`, status: 'Completed' };
    zetexa.orders.push(order);
    zetexa.esims.set(order.iccid, { sim_status: 'UNUSED', packages: [], lpa: `LPA:1$smdp.zetexa.test$${order.order_id}` });
    put(order.iccid, order.package_id, order.order_id);
    return order;
  }
  function put(iccid, package_id, order_id) {
    esim(iccid).packages.push({ package_id, order_id, order_package_id: randomUUID(), used: 0, start: null, end: null });
  }
  /** Somebody orders by hand in the partner portal. */
  zetexa.byHand = (package_id) => {
    const p = packOf(package_id);
    zetexa.wallet -= cents(p.price);
    return make({ package_id, price: cents(p.price), byHand: true });
  };
  /** Somebody uses data. The first of it starts the package. */
  zetexa.use = (iccid, mb) => {
    const e = esim(iccid);
    e.sim_status = 'ENABLE';
    const now = e.packages.find((p) => p.used < packOf(p.package_id).data_in_mb) ?? e.packages.at(-1);
    if (!now.start) Object.assign(now, { start: zetexa.now(), end: zetexa.now() + packOf(now.package_id).validity * 86_400_000 });
    now.used += mb;
    return now;
  };
  const sign = (what, secret = zetexa.secret) => {
    const raw = JSON.stringify(what);
    return { raw, headers: { 'content-type': 'application/json', 'x-zetexa-signature': `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}` } };
  };
  /** Its report about a package: 0 when it starts, 90 when 90% is used. */
  zetexa.report = (iccid, percent, secret) => {
    const p = esim(iccid).packages.findLast((x) => x.start);
    const local = (time) => plainTime(time + zetexa.zone * 3_600_000);
    return sign({ sim_details: { iccid, imsi_number: '204040000000001', order_id: p.order_id, package_id: p.package_id, activation_date: local(p.start), expiry_date: local(p.end), status: 'Active', threshold_percentage: percent } }, secret);
  };
  /** Its report about the eSIM itself. */
  zetexa.profile = (iccid, status) => sign({ eid: '89049032000000000000000000000001', iccid, imsi: '204040000000001', status, subsId: 'x' });

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const url = new URL(req.url, 'http://x');
      const path = `${req.method} ${url.pathname}`;
      const send = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
      const no = (message, status = 200) => send({ success: false, message }, status);
      const strange = (what) => { zetexa.strange.push(`${path}: ${what}`); return no(what, 400); };
      if (req.headers.accesstoken !== zetexa.login.ZETEXA_ACCESS_TOKEN) return no('AccessToken is missing or invalid.', 403);
      if (zetexa.down) return no('Something went wrong', 500);
      if (req.method === 'POST' && raw && req.headers['content-type'] !== 'application/json') return strange('Not JSON.');
      const body = raw ? JSON.parse(raw) : {};
      if (path === 'POST /v1/Create-Token') {
        if (body.email !== zetexa.login.ZETEXA_EMAIL || body.password !== zetexa.login.ZETEXA_PASSWORD) return no('Invalid email or password.');
        zetexa.signIns++;
        zetexa.session = randomUUID();
        return send({ success: true, session_token: zetexa.session });
      }
      if (req.headers.authorization !== `Bearer ${zetexa.session}`) return no('Session token is missing or invalid.', 401);
      zetexa.calls.push([path, body, url.search]);
      const only = (...fields) => Object.keys(body).find((k) => !fields.includes(k));

      if (path === 'GET /v2/Regions-List') return send({ success: true, data: ['Europe', 'Middle East', 'Asia'].map((r, id) => ({ id, name: r, image: '' })) });
      if (path === 'GET /v3/Packages-List' || path === 'GET /v4/Packages-List') {
        const q = Object.fromEntries(url.searchParams);
        if (!['Country', 'Region'].includes(q.filterby) || !(q.country_code || q.region_name)) return strange('filterby is missing.');
        const of = path.includes('v4') ? esim(q.iccid) : {};
        const data = zetexa.packages
          .filter((p) => (q.filterby === 'Country' ? !p.region && p.countries.some((c) => c.countryiso2 === q.country_code) : p.region === q.region_name))
          .filter((p) => (!q.plan_name || String(p.package_category) === q.plan_name) && !of?.not?.includes(p.package_id))
          .map(({ region, ...p }) => p);
        return data.length ? send({ success: true, currency_code: 'USD', data }) : send({ success: false, message: 'No packages found', data: [] });
      }
      if (path === 'POST /v1/Reseller-Balance') return send({ success: true, message: 'Reseller Balance fetched successfully', balance: zetexa.wallet / 100 });

      if (path === 'POST /v2/Create-Order') {
        if (only(...ORDER)) return strange(`Unknown field ${only(...ORDER)}`);
        const missing = ORDER.slice(0, 7).filter((f) => !body[f]);
        if (missing.length) return send({ success: false, errors: missing.map((field) => ({ field, message: 'is required' })) }, 400);
        if (zetexa.broken > 0) { zetexa.broken--; return no('Something went wrong', 500); }
        if (zetexa.refuse) return no(zetexa.refuse);
        const p = packOf(body.package_id);
        if (!p?.status) return no('Package not found.');
        const price = cents(p.price) * body.quantity;
        if (price > zetexa.wallet) return no('Insufficient wallet balance.');
        zetexa.wallet -= price;
        const order = make({ ...body, price });
        zetexa.meanwhile?.();
        if (zetexa.loseAnswer > 0) { zetexa.loseAnswer--; return no('Gateway timeout', 504); }
        const sims = zetexa.codeLater > 0 ? [] : [{ iccid: order.iccid, lpa_server: esim(order.iccid).lpa, status: 'AFFECTED' }];
        return send({ success: true, message: 'Order Created successfully', order_id: order.order_id, total: `$ ${dollars(price)}`, status: sims.length ? 'Completed' : 'Processing', sims });
      }
      const order = zetexa.orders.find((o) => o.order_id === (body.order_id ?? url.searchParams.get('order_id')));
      if (path === 'GET /v1/get-qrcode-details') {
        if (!order) return no('Order not found.');
        if (zetexa.codeLater > 0) { zetexa.codeLater--; return no('QR codes are being generated.'); }
        return send({ success: true, message: 'QR codes retrieved successfully', qr_codes: [{ order_id: order.order_id, orderline_id: 'x', iccid: order.iccid, plan_id: order.package_id, plan_name: packOf(order.package_id).package_name, lpa_server: esim(order.iccid).lpa, qr_code: 'data:image/png;base64,AAAA' }] });
      }
      if (path === 'GET /v1/Orders-List') {
        const [page, size] = [Number(url.searchParams.get('page') ?? 1), Number(url.searchParams.get('page_size') ?? 10)];
        const all = [...zetexa.orders].reverse();
        return send({
          success: true, message: 'Order List fetched successfully', total_pages: Math.max(1, Math.ceil(all.length / size)), current_page: page, total_records: all.length,
          data: all.slice((page - 1) * size, page * size).map((o) => ({ order_id: o.order_id, order_status: o.status, email: o.email, currency: 'USD', payment_method_name: 'wallet', total_net: dollars(o.price), tax: '0.00', total_gross: dollars(o.price), created_on: plainTime(o.created), total_value: o.price / 100 }))
        });
      }
      if (path === 'POST /v2/Order-Details') {
        if (!order) return no('Order not found.');
        const p = packOf(order.package_id);
        const mine = esim(order.iccid).packages.find((x) => x.order_id === order.order_id);
        return send({
          success: true, data: {
            order: { order_id: order.order_id, currency: 'USD', total_paid: `$ ${dollars(order.price)}`, order_status: order.status, ...(zetexa.tellsOurs && { reseller_orderid: order.reseller_orderid }) },
            packages: [{ package_name: p.package_name, quantity: 1, validity: p.validity, sim_type: 'ESIM', unit_price: `$ ${dollars(order.price)}`, simsdata: [{ iccid: order.iccid, lpa_server: esim(order.iccid).lpa, sim_status: 'FREE', order_package_id: mine?.order_package_id, package_id: p.package_id }] }]
          }
        });
      }
      const e = esim(body.iccid);
      if (path === 'POST /v2/ESim-Usage') {
        if (!e) return no('ICCID not found.');
        const used = e.packages.reduce((n, p) => n + p.used, 0);
        const all = e.packages.reduce((n, p) => n + packOf(p.package_id).data_in_mb, 0);
        const data = (zetexa.counts === 'left' ? all - used : used) * PER_MB[zetexa.unit];
        return send({ success: true, usage: { sim_status: e.sim_status, iccid: body.iccid, data, out_call: '0', in_call: '0', in_sms: '0', out_sms: '0', in_voip: '0', out_voip: '0' } });
      }
      if (path === 'POST /v1/Topup-Plan') {
        if (only('iccid', 'package_id')) return strange(`Unknown field ${only('iccid', 'package_id')}`);
        const p = packOf(body.package_id);
        if (!e || !p?.status || e.not?.includes(p.package_id)) return no('This plan can’t be added to this eSIM.');
        if (zetexa.broken > 0) { zetexa.broken--; return no('Something went wrong', 500); }
        if (cents(p.price) > zetexa.wallet) return no('Insufficient wallet balance.');
        zetexa.wallet -= cents(p.price);
        zetexa.topups.push([body.iccid, p.package_id]);
        put(body.iccid, p.package_id, `t${zetexa.topups.length}`);
        if (zetexa.loseAnswer > 0) { zetexa.loseAnswer--; return no('Gateway timeout', 504); }
        return send({ success: true, message: 'Topup successful' });
      }
      if (path === 'POST /v1/Plan-Refund') {
        const p = e?.packages.find((x) => x.order_package_id === body.order_package_id);
        if (!p) return no('Plan not found.');
        if (p.start) return no('This plan is already activated.');
        const was = zetexa.orders.find((o) => o.order_id === p.order_id);
        if (was?.status === 'Refund') return no('This plan is already refunded.');
        if (was) was.status = 'Refund';
        zetexa.wallet += cents(packOf(p.package_id).price);
        zetexa.refunds.push(body);
        return send({ success: true, message: 'Refunded' });
      }
      strange('Not found.');
    });
  });
  zetexa.stop = () => server.close();
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    zetexa.url = `http://127.0.0.1:${server.address().port}`;
    ok(zetexa);
  }));
}
