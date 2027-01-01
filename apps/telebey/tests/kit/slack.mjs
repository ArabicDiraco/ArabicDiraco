// Stands in for Slack: keeps what the bots send, and can press a button or type a command over Socket Mode.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

/** Just enough of the WebSocket protocol for short pieces of text. */
function talk(socket, onText) {
  let buffer = Buffer.alloc(0);
  socket.on('error', () => {});
  socket.on('data', (d) => {
    buffer = Buffer.concat([buffer, d]);
    while (buffer.length >= 2) {
      let [at, size] = [2, buffer[1] & 127];
      if (size === 126) [at, size] = [4, buffer.length >= 4 ? buffer.readUInt16BE(2) : Infinity];
      if (buffer.length < at + 4 + size) return;
      const mask = buffer.subarray(at, at + 4);
      const text = Buffer.from(buffer.subarray(at + 4, at + 4 + size).map((b, i) => b ^ mask[i % 4]));
      const kind = buffer[0] & 15;
      buffer = buffer.subarray(at + 4 + size);
      if (kind === 1) onText(text.toString());
      if (kind === 8) socket.end(Buffer.from([0x88, 0]));
    }
  });
  return {
    send: (what) => {
      const body = Buffer.from(JSON.stringify(what));
      const head = body.length < 126 ? Buffer.from([0x81, body.length]) : Buffer.from([0x81, 126, body.length >> 8, body.length & 255]);
      socket.write(Buffer.concat([head, body]));
    },
    drop: () => socket.destroy()
  };
}

export function fakeSlack() {
  const slack = { posts: [], deleted: [], answers: [], connections: [], heard: [], busy: 0, fail503: 0 };
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const send = (data, status = 200, headers = {}) => res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(data));
      const body = raw.startsWith('{') ? JSON.parse(raw) : {};
      const token = (req.headers.authorization ?? '').replace('Bearer ', '');
      if (req.url.startsWith('/answer/')) return slack.answers.push({ to: req.url.slice(8), ...body }) && send({ ok: true });
      if (!token.startsWith('xo') && !token.startsWith('xa')) return send({ ok: false, error: 'not_authed' });
      if (slack.busy > 0) return slack.busy-- && send({ ok: false, error: 'ratelimited' }, 429, { 'retry-after': '1' });
      if (slack.fail503 > 0 && req.url === '/api/chat.postMessage') return slack.fail503-- && send({ ok: false, error: 'service_unavailable' }, 503);
      if (req.url === '/api/auth.test') return send({ ok: true, user_id: 'U0TELEBEYBOT', bot_id: 'B0TELEBEY' });
      if (req.url === '/api/users.info') {
        const uid = String(body.user ?? 'U0AGENT');
        return send({ ok: true, user: { id: uid, name: 'agent', real_name: uid === 'U0AGENT2' ? 'Nadia Support' : 'Omar Support', profile: { display_name: uid === 'U0AGENT2' ? 'Nadia' : 'Omar' } } });
      }
      if (req.url === '/api/chat.postMessage') {
        const ts = `${1_800_000_000 + slack.posts.length}.000100`;
        slack.posts.push({ ...body, token, ts, raw });
        return send({ ok: true, ts, channel: body.channel });
      }
      if (req.url === '/api/chat.delete') return slack.deleted.push(body) && send({ ok: true });
      if (req.url === '/api/apps.connections.open') return send({ ok: true, url: `${slack.url.replace('http', 'ws')}/link` });
      send({ ok: false, error: 'unknown_method' });
    });
  });
  server.on('upgrade', (req, socket) => {
    const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const line = talk(socket, (text) => slack.heard.push({ line, ...JSON.parse(text) }));
    line.open = true;
    socket.on('close', () => (line.open = false));
    slack.connections.push(line);
    line.send({ type: 'hello' });
  });
  slack.stop = () => {
    for (const line of slack.connections) line.drop();
    server.close();
  };
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    slack.url = `http://127.0.0.1:${server.address().port}`;
    slack.api = `${slack.url}/api`;
    ok(slack);
  }));
}
