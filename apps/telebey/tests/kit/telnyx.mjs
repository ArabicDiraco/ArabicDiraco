// Stands in for Telnyx, with the addresses and fields of its own library (npm telnyx 7.35). What that library doesn't know is refused.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';

const PURCHASE = ['amount', 'product', 'sim_card_group_id', 'status', 'tags', 'whitelabel_name'];
const UPDATE = ['authorized_imeis', 'data_limit', 'sim_card_group_id', 'status', 'tags'];

export function fakeTelnyx() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const telnyx = {
    cards: [], purchases: [], actions: [], calls: 0,
    /** Answers every call with an error. */
    down: false,
    /** How many times it still says that there is no activation code. */
    codeLater: 0,
    /** Sells, but the answer gets lost. */
    loseAnswer: false,
    env: { SUPPLIER: 'telnyx', TELNYX_API_KEY: 'test-key', TELNYX_PUBLIC_KEY: Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url').toString('base64') }
  };
  telnyx.card = (iccid) => telnyx.cards.find((c) => c.iccid === iccid);
  /** What a SIM used this month, in MB. Data makes a card on standby go live, like at Telnyx. */
  telnyx.use = (iccid, mb) => {
    const card = telnyx.card(iccid);
    if (!['standby', 'enabled'].includes(card.status)) throw new Error(`This card is ${card.status}, so it can't use data.`);
    card.used = mb;
    card.status = card.limit !== undefined && mb >= card.limit ? 'data_limit_exceeded' : 'enabled';
  };
  /** A report, signed the way Telnyx signs. */
  telnyx.report = (what, { at = Math.floor(Date.now() / 1000), key = privateKey } = {}) => {
    const raw = JSON.stringify(what);
    return { raw, headers: { 'content-type': 'application/json', 'telnyx-timestamp': String(at), 'telnyx-signature-ed25519': sign(null, Buffer.from(`${at}|${raw}`), key).toString('base64') } };
  };

  const shown = (c) => ({
    id: c.id, record_type: 'sim_card', iccid: c.iccid, imsi: c.imsi, type: 'esim', status: { value: c.status, reason: null }, tags: c.tags, actions_in_progress: false,
    data_limit: c.limit === undefined ? null : { amount: String(c.limit), unit: 'MB' }, current_billing_period_consumed_data: { amount: c.used.toFixed(1), unit: 'MB' }
  });
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      telnyx.calls++;
      const send = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
      const wrong = (detail, status = 422) => send({ errors: [{ code: '10015', title: 'Bad Request', detail }] }, status);
      if (req.headers.authorization !== 'Bearer test-key') return wrong('Authentication failed', 401);
      if (telnyx.down) return wrong('Service unavailable', 503);
      const url = new URL(req.url, 'http://x');
      const body = raw ? JSON.parse(raw) : {};
      if (req.method === 'GET' && url.pathname === '/v2/sim_cards') {
        const [iccid, tags] = ['filter[iccid]', 'filter[tags]'].map((k) => url.searchParams.get(k));
        const data = telnyx.cards.filter((c) => (!iccid || c.iccid.includes(iccid)) && (!tags || tags.split(',').every((t) => c.tags.includes(t))));
        return send({ data: data.map(shown), meta: { page_number: 1, page_size: 20, total_pages: 1, total_results: data.length } });
      }
      if (req.method === 'POST' && url.pathname === '/v2/actions/purchase/esims') {
        const strange = Object.keys(body).filter((k) => !PURCHASE.includes(k));
        if (strange.length || !Number.isInteger(body.amount) || !['enabled', 'disabled', 'standby'].includes(body.status)) return wrong(`Unknown: ${strange}`);
        telnyx.purchases.push(body);
        const n = telnyx.cards.length + 1;
        const card = { id: randomUUID(), iccid: `891230000000000${String(n).padStart(4, '0')}`, imsi: `31131000000${String(n).padStart(4, '0')}`, status: body.status, tags: body.tags ?? [], used: 0, limit: undefined };
        telnyx.cards.push(card);
        return telnyx.loseAnswer ? wrong('Gateway timeout', 504) : send({ data: [shown(card)], errors: [] }, 202);
      }
      const [, id, what] = /^\/v2\/sim_cards\/([\w-]+)(?:\/(.+))?$/.exec(url.pathname) ?? [];
      const card = telnyx.cards.find((c) => c.id === id);
      if (!card) return wrong('Not found', 404);
      if (req.method === 'PATCH' && !what) {
        const { amount, unit } = body.data_limit ?? {};
        if (Object.keys(body).some((k) => !UPDATE.includes(k)) || typeof amount !== 'string' || !(Number(amount) > 0) || !['MB', 'GB'].includes(unit)) return wrong('Wrong limit');
        card.limit = Number(amount) * (unit === 'GB' ? 1024 : 1);
        if (card.status === 'data_limit_exceeded' && card.used < card.limit) card.status = 'enabled';
        return send({ data: shown(card) });
      }
      if (req.method === 'GET' && what === 'activation_code') {
        if (telnyx.codeLater > 0) return telnyx.codeLater-- && wrong('Not ready');
        return send({ data: { record_type: 'sim_card_activation_code', activation_code: `LPA:1$smdp.telnyx.test$${card.id}` } });
      }
      const action = /^actions\/(enable|disable|set_standby)$/.exec(what ?? '')?.[1];
      if (req.method === 'POST' && action) {
        card.status = { enable: 'enabled', disable: 'disabled', set_standby: 'standby' }[action];
        telnyx.actions.push([action, card.iccid]);
        return send({ data: { id: randomUUID(), record_type: 'sim_card_action', sim_card_id: card.id, action_type: action, status: { value: 'in-progress', reason: null } } }, 202);
      }
      wrong('Not found', 404);
    });
  });
  telnyx.stop = () => server.close();
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    telnyx.env.TELNYX_API_URL = `http://127.0.0.1:${server.address().port}/v2`;
    ok(telnyx);
  }));
}
