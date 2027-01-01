// Sends nonsense to every address of the API. Nothing may fall over, and no answer may tell about the inside of the server.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const ROUTES = resolve(import.meta.dirname, '../src/routes/api/telebey');
const SHAPES = readFileSync(resolve(import.meta.dirname, '../src/lib/server/shapes.ts'), 'utf8');
const routes = readdirSync(ROUTES, { recursive: true }).map(String).filter((f) => f.endsWith('+server.ts')).sort().map((f) => {
  const code = readFileSync(resolve(ROUTES, f), 'utf8');
  const verbs = [...code.matchAll(/^export const (POST|PUT|PATCH|DELETE)\b/gm)].map((m) => ({ verb: m[1], code: code.slice(m.index, code.indexOf('\n};', m.index)) }));
  return { path: `/api/telebey/${f.replace(/\/?\+server\.ts$/, '')}`, verbs };
});
/** What the customer really has, so nonsense gets further than “that isn’t yours”. Not for DELETE, because then it’s gone. */
const own = {};
const addressOf = (path, verb) => {
  const [start] = Object.keys(own).filter((p) => verb !== 'DELETE' && path.startsWith(p));
  return (start ? path.replace(start, own[start]) : path).replace('[imsi]', '901700000000009').replace(/\[\w+\]/g, 'xxxxxxxxxxxxxxxx');
};
/** What a server says when something inside it went wrong. */
const INSIDE = /SQLITE|SELECT |syntax error|TypeError|ReferenceError|Cannot read|undefined|is not a function|is not iterable|node:|\.ts:|\.js:|\/home\/|\/app\/|at \w+ \(/i;

let site, amal, admin;
before(async () => {
  site = await openSite();
  amal = site.member('amal');
  admin = site.admin();
  const firm = { name: 'Palm Trading LLC', country: 'AE', registration: 'CN-1284739', tax: '100428374900003', address: 'Office 12, Bay Tower', city: 'Dubai' };
  const { company } = (await site.ask('POST', '/api/telebey/companies', { as: amal, body: firm })).json;
  const { home } = (await site.ask('POST', '/api/telebey/homenet', { as: amal, body: { country: 'AE', city: 'Dubai', area: 'Al Barsha', kind: 'villa', building: '12 Palm Street', unit: '' } })).json;
  own['/api/telebey/companies/[id]'] = `/api/telebey/companies/${company.id}`;
  own['/api/telebey/homenet/homes/[id]'] = `/api/telebey/homenet/homes/${home.id}`;
});
after(() => site?.close());

test('every address that reads a body has a list of what may be in it', () => {
  const missing = [];
  for (const { path, verbs } of routes) {
    for (const { verb, code } of verbs) {
      if (!/request\.json\(\)|bodyOf\(/.test(code)) continue;
      const own = SHAPES.slice(SHAPES.indexOf(`'${path}': {`));
      if (!SHAPES.includes(`'${path}': {`) || !new RegExp(`^[^\\n]*(\\n(?!  '/api)[^\\n]*)*?\\b${verb}: `).test(own)) missing.push(`${verb} ${path}`);
    }
  }
  assert.deepEqual(missing, []);
});

const deep = JSON.parse('{"a":'.repeat(200) + '1' + '}'.repeat(200));
const NONSENSE = [
  null, [], 'words', 42, {}, deep, [[[]]], JSON.parse('{"__proto__":{"admin":true},"constructor":{"prototype":{"x":1}}}'),
  ...['action', 'name', 'hash', 'items', 'userEmail', 'email', 'content', 'message', 'simId', 'planId', 'status', 'country', 'title', 'features', 'countries', 'priceCents', 'folderHash', 'fileHashes', 'imsi', 'k']
    .flatMap((field) => [{ [field]: { $ne: null } }, { [field]: [{}] }, { [field]: -1e308 }, { [field]: "' OR 1=1 --" }, { [field]: '\u0000' }])
];
for (const [who, as] of [['a stranger', () => undefined], ['a customer', () => amal], ['an administrator', () => admin]]) {
  test(`nonsense from ${who} breaks nothing and shows nothing`, async () => {
    const wrong = [];
    for (const { path, verbs } of routes) {
      for (const { verb } of verbs) {
        // The one address where a key is made on purpose with any body.
        if (path === '/api/telebey/vault' && who === 'an administrator') continue;
        const answers = await Promise.all(NONSENSE.map((body) => site.ask(verb, addressOf(path, verb), { as: as(), body })));
        answers.forEach((r, i) => {
          if (r.status >= 500 || INSIDE.test(r.text)) wrong.push(`${verb} ${path} ${JSON.stringify(NONSENSE[i]).slice(0, 60)} → ${r.status} ${r.text.slice(0, 160)}`);
        });
      }
    }
    assert.deepEqual(wrong.slice(0, 30), []);
    if (as() === amal) assert.equal((await site.ask('GET', own['/api/telebey/companies/[id]'], { as: amal })).status, 200, 'the company is still there');
  });
}

test('what isn’t JSON, or isn’t there, is refused in plain words', async () => {
  for (const body of ['{', 'a=1', '<xml/>', '\u0000']) {
    const r = await site.ask('POST', '/api/telebey/community', { as: amal, raw: body, headers: { 'content-type': 'application/json' } });
    assert.equal(r.status, 400, body);
    assert.equal(r.json.error, 'Something you filled in isn’t right. Check it and try again.');
  }
  const none = await site.ask('POST', '/api/telebey/community', { as: amal });
  assert.equal(none.status, 400);
});

test('a field that isn’t on the list never reaches the code behind it', async () => {
  const r = await site.ask('POST', '/api/telebey/orders', { as: amal, body: { items: [{ id: 'nothing', quantity: 1, unitPrice: 1 }], simType: 'esim', status: 'paid', userEmail: 'boss@example.com' } });
  assert.equal(r.status, 400, r.text);
  const wrong = await site.ask('POST', '/api/telebey/plans', { as: admin, body: { name: 'Test', priceCents: 'free' } });
  assert.deepEqual([wrong.status, wrong.json.field], [400, 'priceCents']);
});
