// Stands in for AUTHENTIC, with real signatures. `approve` is the finger on the phone.
import { generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';

export function authentic() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const devicePublicKey = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString('base64');
  const requests = new Map();
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const send = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
      if (req.headers.authorization !== `Basic ${Buffer.from('telebey:test-secret').toString('base64')}`) return send({ code: 'unauthorized' }, 401);
      if (req.method === 'POST' && req.url === '/v1/login-requests') {
        const r = { id: randomUUID(), code: randomBytes(8).toString('hex'), status: 'pending', channel: JSON.parse(raw).channel };
        requests.set(r.id, r);
        return send({ ...r, link: `https://authic.org/l/${r.id}`, appLink: `authentic://l/${r.id}`, displayCode: '12-34', expiresAt: new Date(Date.now() + 120_000).toISOString(), qrSvg: '<svg/>' });
      }
      const r = requests.get(req.url.split('/').at(-1));
      return r ? send({ id: r.id, status: r.status, channel: r.channel, result: r.result }) : send({}, 404);
    });
  });
  const approve = (id, subject, email) => {
    const r = requests.get(id);
    const signedPayload = `AUTHENTIC-APPROVAL-v1\nid=${id}\nclient=telebey\ndecision=approve\ntransaction=none\ncode=${r.code}`;
    r.status = 'approved';
    r.result = {
      signedPayload, signature: sign('sha256', Buffer.from(signedPayload), { key: privateKey, dsaEncoding: 'der' }).toString('base64'),
      devicePublicKey, subject, email, channel: r.channel, deviceName: 'iPhone', approvedAt: new Date().toISOString()
    };
  };
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}`;
    ok({ approve, stop: () => server.close(), env: { AUTHENTIC_BASE: url, AUTHENTIC_CLIENT_ID: 'telebey', AUTHENTIC_CLIENT_SECRET: 'test-secret' } });
  }));
}

/** Signs in the way a browser does it, and gives back who that is for `site.ask`. */
export async function signInWith(app, site, subject, email, headers = {}) {
  const jar = {};
  const step = async (method, path, body) => {
    const r = await site.ask(method, path, { body, as: { cookie: Object.entries(jar).map((c) => c.join('=')).join('; ') }, headers });
    for (const line of r.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
      if (value) jar[name] = value; else delete jar[name];
    }
    return r;
  };
  const started = await step('POST', '/authentic/start', { channel: 'qr' });
  app.approve(started.json.id, subject, email);
  const { json } = await step('GET', '/authentic/status');
  if (json?.status !== 'approved') throw new Error(`Signing in didn’t work: ${JSON.stringify(json)}`);
  return { cookie: Object.entries(jar).map((c) => c.join('=')).join('; ') };
}
