// Stands in for the services outside: the Arabic Diraco API, which knows who the administrators are, and Stripe.
import { createServer } from 'node:http';

const PEOPLE = {
  admintoken: { id: '1', role: 'Admin', status: 'Active', username: 'boss', displayName: 'Boss', email: 'boss@example.com' },
  editortoken: { id: '2', role: 'Editor', status: 'Active', username: 'eddy', displayName: 'Eddy', email: 'eddy@example.com' },
  gonetoken: { id: '3', role: 'Admin', status: 'Suspended', username: 'gone', displayName: 'Gone', email: 'gone@example.com' }
};

export function outside() {
  const sessions = new Map();
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      const send = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
      const { pathname } = new URL(req.url, 'http://x');
      if (pathname === '/api/v1/auth/me') {
        const who = PEOPLE[/^Bearer (\w+)$/.exec(req.headers.authorization ?? '')?.[1]];
        return who ? send(who) : send({}, 401);
      }
      if (pathname === '/v1/checkout/sessions' && req.method === 'POST') {
        const form = new URLSearchParams(body);
        let total = 0;
        for (let i = 0; form.has(`line_items[${i}][quantity]`); i++) total += Number(form.get(`line_items[${i}][quantity]`)) * Number(form.get(`line_items[${i}][price_data][unit_amount]`));
        const id = `cs_${sessions.size + 1}`;
        sessions.set(id, { id, url: 'http://localhost/pay', status: 'open', payment_status: 'unpaid', amount_total: total, currency: 'usd', expires_at: Number(form.get('expires_at')), metadata: { order_id: form.get('metadata[order_id]') }, success_url: form.get('success_url'), cancel_url: form.get('cancel_url') });
        return send(sessions.get(id));
      }
      const [, id, end] = /^\/v1\/checkout\/sessions\/(\w+)(\/expire)?$/.exec(pathname) ?? [];
      if (id && sessions.has(id)) {
        if (end) sessions.get(id).status = 'expired';
        return send(sessions.get(id));
      }
      send({}, 404);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, sessions, stop: () => server.close() })));
}
