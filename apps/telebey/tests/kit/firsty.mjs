// Stands in for Firsty, after its own documents: https://developers.firsty.app/openapi.json. It keeps its answer to every key, also when that was
// no, and gives it again. That is what makes buying there tricky.
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { EUROPE } from './zetexa.mjs';

const plan = (planReference, name, gb, days, regionName, countryCodes, more = {}) => ({
  planReference, name, type: 'data', allowance: { unit: 'mb', count: gb * 1024 }, validity: { unit: 'day', count: days }, renewal: null, alignment: 'relative', coverage: { regionName, countryCodes }, recurring: false, ...more
});
const PLANS = () => [
  plan('FUAE10', '10GB - 30 Days', 10, 30, 'United Arab Emirates', ['AE']),
  plan('FUAE10R', '10GB every month', 10, 30, 'United Arab Emirates', ['AE'], { recurring: true }),
  plan('FUAE5', '5GB - 30 Days', 5, 30, 'United Arab Emirates', ['AE']),
  plan('FGCC15', '15GB - 30 Days', 15, 30, 'Gulf', ['AE', 'SA', 'QA', 'KW', 'BH', 'OM']),
  plan('FEU20', '20GB - 30 Days', 20, 30, 'Europe', EUROPE),
  plan('FWORLD1', '1GB - 7 Days', 1, 7, 'World', 'AE SA QA KW BH OM US GB JP AU SG CA NL TH KR BR IN IT LK ZA CN PK NP ES MT FR CH BD AF NZ IQ SE HU PL MX AR DE AT BE PT GR'.split(' '))
];
const EVENTS = [
  'esim.lifecycle.activated', 'esim.lifecycle.suspended', 'esim.lifecycle.terminated', 'esim.mccswitch', 'package.activated', 'package.usage', 'package.usage.threshold', 'package.throttled', 'package.exhausted', 'package.ended'
];

export function fakeFirsty() {
  const firsty = {
    login: { FIRSTY_CLIENT_ID: 'f-client', FIRSTY_CLIENT_SECRET: 'f-secret' },
    plans: PLANS(), esims: [], calls: [], strange: [], endpoints: [], keys: new Map(),
    down: false,
    /** No money on the account. */
    broke: false,
    /** How many orders work while the answer gets lost. */
    loseAnswer: 0,
    /** The same, and then there is no answer at all. */
    hangUp: 0,
    now: () => Date.now()
  };
  firsty.sold = () => firsty.esims.flatMap((e) => e.packages.map((p) => p.planReference));
  firsty.esim = (iccid) => firsty.esims.find((e) => e.iccid === iccid);
  const stamp = (time = firsty.now()) => new Date(time).toISOString();
  function add(e, planReference, externalTransactionId) {
    const p = firsty.plans.find((x) => x.planReference === planReference);
    const live = e.lifecycleStatus === 'active';
    const made = {
      packageReference: `${planReference}_${e.packages.length + 1}`, externalTransactionId, planReference, type: 'data', status: live ? 'active' : 'pending', recurring: p.recurring, activatedAt: live ? stamp() : null,
      expiresAt: live ? stamp(firsty.now() + p.validity.count * 86_400_000) : null, usage: { total: p.allowance.count, used: 0, remaining: p.allowance.count, unit: 'mb' }
    };
    e.packages.push(made);
    return made;
  }
  /** The customer installs it and uses data. */
  firsty.use = (iccid, mb) => {
    const e = firsty.esim(iccid);
    if (e.lifecycleStatus === 'preactive') {
      e.lifecycleStatus = 'active';
      for (const p of e.packages) Object.assign(p, { status: 'active', activatedAt: stamp(), expiresAt: stamp(firsty.now() + 30 * 86_400_000) });
    }
    Object.assign(e.packages.at(-1).usage, { used: mb, remaining: e.packages.at(-1).usage.total - mb });
  };
  firsty.report = (type, data, secret = firsty.endpoints.at(-1)?.signingSecret) => {
    const raw = JSON.stringify({ type, timestamp: stamp(), data });
    const [id, at] = [randomUUID(), Math.floor(firsty.now() / 1000)];
    const seal = createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(`${id}.${at}.${raw}`).digest('base64');
    return { raw, headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(at), 'webhook-signature': `v1,${seal}` } };
  };
  const newSecret = () => `whsec_${Buffer.from(randomUUID()).toString('base64')}`;

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const url = new URL(req.url, 'http://x');
      const path = url.pathname.replace('/api/v3', '');
      const what = `${req.method} ${path}`;
      const key = req.headers['x-idempotency-key'];
      const send = (data, status = 200) => {
        if (key && ![401, 423, 429].includes(status)) firsty.keys.set(key, { of: what + raw, status, data });
        res.writeHead(status, { 'content-type': status < 400 ? 'application/json' : 'application/problem+json' }).end(JSON.stringify(data));
      };
      const no = (status, code, detail) => send({ type: `https://developers.firsty.app/errors/${code}`, title: code, status, code, detail }, status);
      const page = (data) => send({ data, pagination: { limit: 100, hasMore: false, nextCursor: null } });
      if (what === 'POST /auth/token') {
        const form = new URLSearchParams(raw);
        if (form.get('client_id') !== firsty.login.FIRSTY_CLIENT_ID || form.get('client_secret') !== firsty.login.FIRSTY_CLIENT_SECRET) return no(401, 'unauthorized', 'Invalid client.');
        firsty.token = randomUUID();
        return send({ access_token: firsty.token, token_type: 'Bearer', expires_in: 86_400 });
      }
      if (req.headers.authorization !== `Bearer ${firsty.token}`) return no(401, 'unauthorized', 'Invalid or missing bearer token.');
      const body = raw ? JSON.parse(raw) : {};
      firsty.calls.push([what, body, key]);
      const before = key && firsty.keys.get(key);
      if (before) {
        if (before.of !== what + raw) return res.writeHead(422, { 'content-type': 'application/problem+json' }).end('{"code":"idempotency_key_reused","detail":"Another request had this key."}');
        return res.writeHead(before.status, { 'content-type': 'application/json' }).end(JSON.stringify(before.data));
      }
      if (firsty.down) return no(503, 'unavailable', 'Back soon.');
      const lost = () => firsty.loseAnswer > 0 && firsty.loseAnswer-- > 0;
      /** It did what we asked, and remembers its answer. But nobody hears it. */
      const hangsUp = (data, status) => {
        if (!firsty.hangUp) return false;
        firsty.hangUp--;
        firsty.keys.set(key, { of: what + raw, status, data });
        res.destroy();
        return true;
      };

      if (what === 'GET /catalog/packages') return page(firsty.plans);
      if (what === 'GET /catalog/webhook-event-types') return send({ data: EVENTS.map((eventType) => ({ eventType })) });
      if (path.startsWith('/management/webhooks')) {
        const [, , , ref, rotate] = path.split('/');
        const mine = firsty.endpoints.find((e) => e.webhookEndpointReference === ref);
        const shown = ({ signingSecret, ...e }) => e;
        if (req.method === 'GET') return page(firsty.endpoints.map(shown));
        if (!ref) {
          const made = { webhookEndpointReference: `WH${String(firsty.endpoints.length + 1).padStart(6, '0')}`, active: true, ...body, signingSecret: newSecret() };
          firsty.endpoints.push(made);
          return send({ data: made }, 201);
        }
        if (!mine) return no(404, 'not_found', 'Webhook not found.');
        if (rotate) return send({ data: Object.assign(mine, { signingSecret: newSecret() }) });
        return send({ data: shown(Object.assign(mine, body)) });
      }
      if (what === 'GET /profiles') {
        const [by, value] = [...url.searchParams].find(([k]) => k !== 'limit');
        return page(firsty.esims.filter((e) => e[by] === value).map(({ packages, activationCode, ...esim }) => ({ esim })));
      }
      if (what === 'POST /esims') {
        if (firsty.broke) return no(402, 'payment_required', 'Your balance is too low.');
        if (firsty.esims.some((e) => e.externalProfileId === body.externalProfileId)) return no(409, 'identifier_taken', 'externalProfileId is taken.');
        if (body.packages.some((p) => !firsty.plans.some((x) => x.planReference === p.planReference))) return no(404, 'not_found', 'Plan not found.');
        const n = String(firsty.esims.length + 1).padStart(4, '0');
        const e = {
          profileReference: `1234567890${n}`, externalProfileId: body.externalProfileId, esimReference: `987654321${n}`, iccid: `894450000000000${n}`, activationCode: `LPA:1$smdp.firsty.test$F${n}`,
          esimVariant: body.esimVariant, lifecycleStatus: 'preactive', msisdns: [], packages: []
        };
        firsty.esims.push(e);
        for (const p of body.packages) add(e, p.planReference, p.externalTransactionId);
        if (hangsUp({ data: e }, 201)) return;
        return lost() ? no(504, 'timeout', 'Gateway timeout.') : send({ data: e }, 201);
      }
      const [, profile, esim, rest = ''] = /^\/profiles\/(\d+)\/esims\/(\d+)(\/.*)?$/.exec(path) ?? [];
      const e = firsty.esims.find((x) => x.profileReference === profile && x.esimReference === esim);
      if (!e) {
        firsty.strange.push(what);
        return no(404, 'not_found', 'Not found.');
      }
      if (!rest) return send({ data: e });
      if (rest === '/packages' && req.method === 'POST') {
        if (firsty.broke) return no(402, 'payment_required', 'Your balance is too low.');
        if (!firsty.plans.some((x) => x.planReference === body.planReference)) return no(404, 'not_found', 'Plan not found.');
        const made = add(e, body.planReference, body.externalTransactionId);
        return lost() ? no(504, 'timeout', 'Gateway timeout.') : send({ data: made });
      }
      if (rest === '/packages') return send({ data: { packages: e.packages } });
      if (rest === '/packages/history') return page(e.packages);
      if (rest === '/usage/history' || rest === '/sessions') return page([]);
      if (rest === '/lifecycle') {
        const to = { suspend: 'suspended', reactivate: 'active', activate: 'active' }[body.operation];
        if (body.operation === 'activate' && e.lifecycleStatus !== 'preactive') return no(409, 'invalid_state_transition', 'No.');
        e.lifecycleStatus = to;
        return send({ data: { ...e } });
      }
      firsty.strange.push(what);
      no(404, 'not_found', 'Not found.');
    });
  });
  firsty.stop = () => server.close();
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    firsty.url = `http://127.0.0.1:${server.address().port}`;
    ok(firsty);
  }));
}
