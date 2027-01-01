// Stands in for a supplier that speaks the contract in docs/telecom.md (SUPPLIER=http).
import { createServer } from 'node:http';

export function fakeContract() {
  const supplier = {
    /** By SIM number: { status, usedMb, packages: [] } */
    lines: new Map(), sold: [], down: false,
    env: { SUPPLIER: 'http', SUPPLIER_NAME: 'Contract', SUPPLIER_API_KEY: 'contract-key' }
  };
  const seen = new Map();
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const send = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
      if (req.headers.authorization !== 'Bearer contract-key') return send({ error: 'Who are you?' }, 401);
      if (supplier.down) return send({ error: 'Back soon' }, 503);
      const body = raw ? JSON.parse(raw) : {};
      const key = req.headers['idempotency-key'];
      const once = (work) => {
        if (!key || !seen.has(key)) seen.set(key, work());
        return send(seen.get(key));
      };
      if (req.method === 'GET' && req.url === '/coverage') return send({ items: [{ country: 'United Arab Emirates', networks: ['du'] }] });
      if (req.method === 'POST' && req.url === '/esims') {
        return once(() => {
          const iccid = `899710000000000${String(supplier.lines.size + 1).padStart(4, '0')}`;
          supplier.lines.set(iccid, { status: 'active', usedMb: 0, packages: [body.package] });
          supplier.sold.push(iccid);
          return { iccid, activationCode: `LPA:1$smdp.contract.test$${iccid}` };
        });
      }
      const [, iccid, what = ''] = /^\/lines\/(\d+)(?:\/(\w+))?$/.exec(req.url) ?? [];
      const line = supplier.lines.get(iccid);
      if (!line) return send({ error: 'Unknown line' }, 404);
      if (req.method === 'GET') return send({ iccid, status: line.status, usedMb: line.usedMb });
      if (what === 'block' || what === 'unblock') {
        line.status = what === 'block' ? 'blocked' : 'active';
        return send({});
      }
      if (what === 'activate') return once(() => ((line.status = 'active'), { status: 'active' }));
      if (what === 'packages') return once(() => (line.packages.push(body.package), {}));
      send({ error: 'Not found' }, 404);
    });
  });
  supplier.stop = () => server.close();
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    supplier.env.SUPPLIER_API_URL = `http://127.0.0.1:${server.address().port}`;
    ok(supplier);
  }));
}
