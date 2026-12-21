// @ts-nocheck — local developer tooling, not part of the app build.
// java-tron's HTTP and JSON-RPC APIs send no CORS headers, so a browser page cannot call a local
// node directly (TronGrid, used on public networks, does send them). This relay forwards
// 127.0.0.1:18090/18091/18548 to the local node's 8090/8091/8548 and adds CORS headers.
// Local development only; binds to 127.0.0.1.
import http from 'node:http';

const ROUTES = { 18090: 8090, 18091: 8091, 18548: 8548 };
for (const [listen, target] of Object.entries(ROUTES)) {
  http
    .createServer((req, res) => {
      const cors = {
        'access-control-allow-origin': req.headers.origin ?? '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': req.headers['access-control-request-headers'] ?? 'content-type',
        'access-control-max-age': '600'
      };
      if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
      const up = http.request({ host: '127.0.0.1', port: target, method: req.method, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${target}` } }, (r) => {
        res.writeHead(r.statusCode ?? 502, { ...r.headers, ...cors });
        r.pipe(res);
      });
      up.on('error', () => res.writeHead(502, cors).end());
      req.pipe(up);
    })
    .listen(Number(listen), '127.0.0.1');
}
console.log('TRON CORS relay on 18090/18091/18548');
