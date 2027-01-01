// The packages a database starts with, and what an update changes in one that is already there.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

const REGIONAL = ['plan-uae', 'plan-saudi', 'plan-gcc', 'plan-europe'];
let site, admin;
before(async () => {
  site = await openSite();
  admin = site.admin();
});
after(() => site?.close());

const plans = async () => (await site.ask('GET', '/api/telebey/plans?all=1', { as: admin })).json.items.filter((p) => p.kind === 'plan');
const shape = (list) => ({ order: list.map((p) => p.id), places: new Set(list.map((p) => p.sortOrder)).size, picks: list.filter((p) => p.popular).map((p) => p.id) });

/** Puts the database back to before the regional packages came, lets `change` do what Admin did in it, and starts the site again. */
async function updateFromBefore(change = () => {}) {
  await site.stop();
  const db = site.db();
  db.prepare(`DELETE FROM telebey_plans WHERE id IN (${REGIONAL.map((id) => `'${id}'`)}) OR id = 'own'`).run();
  db.prepare("DELETE FROM telebey_meta WHERE key IN ('plans_3_regional', 'plans_4')").run();
  ['plan-trip', 'plan-starter', 'plan-traveller', 'plan-explorer', 'plan-unlimited'].forEach((id, i) =>
    db.prepare('UPDATE telebey_plans SET sort_order = ?, popular = ?, updated_at = created_at WHERE id = ?').run(i + 1, id === 'plan-traveller' ? 1 : 0, id));
  change(db);
  await site.start();
  return plans();
}

test('a new database: the regional packages first, and one pick', async () => {
  const { order, places, picks } = shape(await plans());
  assert.deepEqual(order, [...REGIONAL, 'plan-trip', 'plan-starter', 'plan-traveller', 'plan-explorer', 'plan-unlimited']);
  assert.equal(places, order.length);
  assert.deepEqual(picks, ['plan-uae']);
});

test('an older database ends up the same', async () => {
  assert.deepEqual(shape(await updateFromBefore()), { order: [...REGIONAL, 'plan-trip', 'plan-starter', 'plan-traveller', 'plan-explorer', 'plan-unlimited'], places: 9, picks: ['plan-uae'] });
});

test('what Admin picked and put in order stays', async () => {
  const got = shape(await updateFromBefore((db) => {
    db.prepare("UPDATE telebey_plans SET popular = 0 WHERE id = 'plan-traveller'").run();
    db.prepare("UPDATE telebey_plans SET popular = 1, sort_order = 1, updated_at = '2099-01-01' WHERE id = 'plan-explorer'").run();
    db.prepare("UPDATE telebey_plans SET sort_order = 4, updated_at = '2099-01-01' WHERE id = 'plan-trip'").run();
  }));
  assert.deepEqual(got.picks, ['plan-explorer']);
  assert.deepEqual(got.order.filter((id) => !REGIONAL.includes(id)), ['plan-explorer', 'plan-starter', 'plan-traveller', 'plan-trip', 'plan-unlimited']);
});
