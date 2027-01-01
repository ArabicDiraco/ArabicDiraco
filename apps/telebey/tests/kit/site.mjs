// Runs the built site for a test: in an empty folder of its own, on a port of its own, with stand-ins for everything outside.
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { adminPass, DATA_KEY, openDb, ringThatOpens, SESSION_SECRET, signIn } from './keys.mjs';
import { outside } from './outside.mjs';

const BUILD = resolve(import.meta.dirname, '../../build');
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Asks again until it is true. */
export async function until(what, seconds = 10) {
  for (const end = Date.now() + seconds * 1000; ; await wait(50)) {
    const got = await what();
    if (got) return got;
    if (Date.now() > end) throw new Error(`Waited ${seconds} seconds for: ${what}`);
  }
}
const freePort = () => new Promise((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

/** Files of the site itself to change in a test. It has to stay near node_modules, or the site doesn't find what it needs. */
function ownBuild() {
  const copy = mkdtempSync(resolve(BUILD, '../node_modules/.telebey-test-'));
  cpSync(BUILD, copy, { recursive: true });
  return copy;
}

/**
 * `env` comes on top of what a test site always has. An empty value takes something away. `speed` is how much sooner the site does what
 * it does by the clock, and with it `ahead` puts its clock forward. `copy` gives it files of its own, in `build`. `hosts` sends what goes to an
 * address on the web to a stand-in: { 'https://api.example.com': 'http://127.0.0.1:1234' }.
 */
export async function openSite({ env = {}, dir = mkdtempSync(join(tmpdir(), 'telebey-test-')), speed = 0, copy = false, hosts = null } = {}) {
  const others = await outside();
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const site = { url, dir, log: '', others, build: copy ? ownBuild() : BUILD };
  const first = [speed && 'clock.cjs', hosts && 'hosts.cjs'].filter(Boolean).map((file) => `--require ${resolve(import.meta.dirname, file)}`).join(' ');
  const around = { NODE_OPTIONS: first, ...(speed && { CLOCK: join(dir, 'clock'), CLOCK_SPEED: String(speed) }), ...(hosts && { HOSTS: JSON.stringify(hosts) }) };
  let hours = 0;
  site.ahead = async (more) => {
    writeFileSync(join(dir, 'clock'), String((hours += more) * 3_600_000));
    await wait(30);
  };
  site.now = () => Date.now() + hours * 3_600_000;
  let child;

  site.start = async (more = {}) => {
    const all = {
      PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(port), HOST: '127.0.0.1', ORIGIN: url, PUBLIC_SITE_URL: url, SESSION_SECRET, DATA_KEY,
      INTERNAL_ARABICDIRACO_API_URL: others.url, STRIPE_API_BASE: others.url, STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec_test', DELIVERY_FEE_CENTS: '500',
      ...around, ...env, ...more
    };
    child = spawn(process.execPath, [site.build], { cwd: dir, env: Object.fromEntries(Object.entries(all).filter(([, v]) => v !== '')), stdio: ['ignore', 'pipe', 'pipe'] });
    for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (site.log += d));
    const running = child;
    await until(async () => {
      if (running.exitCode !== null) throw new Error(`The site stopped by itself:\n${site.log.slice(-3000)}`);
      return fetch(`${url}/api/telebey/health`).then((r) => r.ok, () => false);
    }, 30);
  };
  site.stop = async () => {
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((ok) => child.once('exit', (_, signal) => ok(signal)));
    const late = setTimeout(() => child.kill('SIGKILL'), 8000);
    child.kill();
    const how = await gone;
    clearTimeout(late);
    // A server gets ten seconds to stop by itself, and then its work is cut off.
    if (how === 'SIGKILL') throw new Error(`The site didn’t stop by itself:\n${site.log.slice(-3000)}`);
  };
  site.close = async () => {
    try { await site.stop(); } finally {
      others.stop();
      rmSync(dir, { recursive: true, force: true });
      if (copy) rmSync(site.build, { recursive: true, force: true });
    }
  };

  /** `as` is what signIn or admin gave back. */
  site.ask = async (method, path, { as, body, headers = {}, raw } = {}) => {
    const h = { origin: url, ...as?.headers, ...(as?.cookie ? { cookie: as.cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers };
    const res = await fetch(url + path, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual', duplex: 'half' });
    const bytes = Buffer.from(await res.arrayBuffer());
    let json = null;
    try { json = JSON.parse(bytes.toString()); } catch { /* not JSON */ }
    return { status: res.status, headers: res.headers, bytes, text: bytes.toString(), json };
  };
  /** The way Admin's own server asks, with ADMIN_LINK_SECRET. `address` and `agent` are of the administrator behind it. */
  site.fromAdmin = (method, path, { as, body, address = '', agent = '', secret = env.ADMIN_LINK_SECRET } = {}) => {
    const raw = body === undefined ? undefined : JSON.stringify(body);
    const hash = (data) => createHash('sha256').update(data ?? '').digest('base64url');
    const [time, once] = [site.now(), randomBytes(16).toString('base64url')];
    const seal = createHmac('sha256', secret)
      .update(['v1', time, once, method, path, hash(as?.headers.authorization), hash(as?.headers['x-telebey-pass']), hash(raw), address, agent].join('\n')).digest('base64url');
    return site.ask(method, path, { as, raw, headers: { ...(raw && { 'content-type': 'application/json' }), 'user-agent': agent, 'x-telebey-address': address, 'x-telebey-link': `v1.${time}.${once}.${seal}` } });
  };
  site.member = (name, more) => signIn(dir, name, { time: site.now(), https: /^https:/.test(env.PUBLIC_SITE_URL ?? ''), ...more });
  site.admin = (token = 'admintoken') => ({ headers: { authorization: `Bearer ${token}`, 'x-telebey-pass': adminPass(dir, { time: site.now() }) } });
  site.db = () => openDb(dir, ringThatOpens(dir));
  site.upload = async (as, name, bytes, type = 'application/octet-stream') => {
    const form = new FormData();
    form.append('file', new File([bytes], name, { type }));
    const res = await fetch(`${url}/api/telebey/cloud/upload`, { method: 'POST', headers: { origin: url, cookie: as.cookie }, body: form });
    return { status: res.status, json: await res.json() };
  };

  await site.start();
  return site;
}
