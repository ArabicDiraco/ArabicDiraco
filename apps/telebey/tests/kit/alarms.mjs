// Where alarms go in a test: a mailbox that keeps every message, and an address on the web that keeps every call.
import { createHmac } from 'node:crypto';
import { createServer as http } from 'node:http';
import { createServer as tcp } from 'node:net';

const listen = (server) => new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server.address().port)));

/** Just enough of SMTP to receive a message. */
export async function mailbox() {
  const box = { messages: [], full: false };
  const server = tcp((socket) => {
    let text = '';
    let letter = null;
    const say = (line) => socket.write(`${line}\r\n`);
    socket.on('error', () => {});
    say('220 mailbox');
    socket.on('data', (d) => {
      text += d;
      for (;;) {
        const end = text.indexOf(letter?.data ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const line = text.slice(0, end);
        text = text.slice(end + (letter?.data ? 5 : 2));
        if (letter?.data) {
          box.messages.push({ to: letter.to, subject: subjectOf(line), text: bodyOf(line) });
          letter = null;
          say('250 kept');
        } else if (/^(EHLO|HELO)/i.test(line)) say('250 mailbox');
        else if (/^MAIL/i.test(line)) { letter = { to: [] }; say(box.full ? '452 The mailbox is full.' : '250 ok'); }
        else if (/^RCPT/i.test(line)) { letter.to.push(/<(.+?)>/.exec(line)[1]); say('250 ok'); }
        else if (/^DATA/i.test(line)) { letter.data = true; say('354 go on'); }
        else if (/^QUIT/i.test(line)) { say('221 bye'); socket.end(); }
        else say('250 ok');
      }
    });
  });
  const port = await listen(server);
  return Object.assign(box, { url: `smtp://127.0.0.1:${port}?ignoreTLS=true`, stop: () => server.close() });
}
const unfolded = (raw) => raw.slice(0, raw.indexOf('\r\n\r\n')).replace(/\r\n[ \t]+/g, ' ');
const words = (text) => text.replace(/\?=\s+=\?/g, '?==?').replace(/=\?utf-8\?([qb])\?(.*?)\?=/gi, (_, how, t) => (how.toLowerCase() === 'b' ? Buffer.from(t, 'base64') : quoted(t.replace(/_/g, ' '))).toString());
const quoted = (t) => Buffer.from(t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
const subjectOf = (raw) => words(/^subject: (.*)$/im.exec(unfolded(raw))?.[1] ?? '');
/** The plain text of it, whatever else is in there. */
function bodyOf(raw) {
  const head = unfolded(raw);
  const body = raw.slice(raw.indexOf('\r\n\r\n') + 4);
  const edge = /boundary="?([^";\r\n]+)/i.exec(head)?.[1];
  if (edge) return bodyOf(body.split(`--${edge}\r\n`).find((part) => /^content-type: text\/plain/im.test(part)) ?? body);
  const how = /^content-transfer-encoding: (\S+)/im.exec(head)?.[1]?.toLowerCase();
  return (how === 'base64' ? Buffer.from(body, 'base64') : how === 'quoted-printable' ? quoted(body) : Buffer.from(body)).toString().replace(/\r\n/g, '\n');
}

/** An address on the web that keeps every call, and says whether its signature is right. */
export async function receiver(secret) {
  const got = { calls: [], answer: 200 };
  const server = http((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      const [, time, seal] = /^t=(\d+),v1=(\w+)$/.exec(req.headers['x-telebey-signature'] ?? '') ?? [];
      const signed = seal === createHmac('sha256', secret).update(`${time}.${raw}`).digest('hex');
      got.calls.push({ ...JSON.parse(raw), signed, late: Math.abs(Date.now() - Number(time)) });
      res.writeHead(got.answer).end();
    });
  });
  const port = await listen(server);
  return Object.assign(got, { url: `http://127.0.0.1:${port}/alarm`, stop: () => server.close() });
}
