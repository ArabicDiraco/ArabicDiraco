// For a supplier that takes so many calls a minute: a customer who just paid never waits behind the checks the server does by itself.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { inBackground, pace } from '../src/lib/server/supplier/pace.ts';
import { whatItCounts } from '../src/lib/server/supplier/counter.ts';

const rest = () => new Promise((ok) => setImmediate(ok));

test('no more calls a minute than agreed, and customers go first', async (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
  const turn = pace(10, 6);
  const gone = [];
  const ask = (name) => turn().then(() => gone.push([name, Date.now()]));
  const count = (name) => gone.filter(([n]) => n === name).length;
  void inBackground(async () => { for (let i = 0; i < 30; i++) void ask('check'); });
  await rest();
  // There is always room for somebody who just paid.
  assert.equal(count('check'), 6);
  for (let i = 0; i < 6; i++) void ask('customer');
  await rest();
  assert.deepEqual([count('check'), count('customer')], [6, 4]);
  for (let s = 0; s < 300; s++) {
    mock.timers.tick(1000);
    await rest();
  }
  assert.deepEqual([count('check'), count('customer')], [30, 6]);
  assert.ok(gone.findIndex(([n], i) => n === 'check' && i > 6) > gone.findLastIndex(([n]) => n === 'customer'), 'the customers went before the other checks');
  for (const [, from] of gone) assert.ok(gone.filter(([, at]) => at >= from && at < from + 60_000).length <= 10);
});

test('what a counter counts shows from an eSIM with known use, and is never guessed', () => {
  const GB10 = 10_240;
  // Never used: nothing on the counter is what was used, the whole package is what is left.
  assert.deepEqual(whatItCounts(0, GB10, 'nothing'), { countsLeft: false });
  assert.deepEqual(whatItCounts(GB10, GB10, 'nothing'), { unit: 'MB', countsLeft: true });
  assert.deepEqual(whatItCounts(10, GB10, 'nothing'), { unit: 'GB', countsLeft: true });
  // Just after the report that 90% is used.
  for (const [unit, perMb] of [['B', 1_048_576], ['KB', 1024], ['MB', 1], ['GB', 1 / 1024]]) {
    assert.deepEqual(whatItCounts(GB10 * 0.91 * perMb, GB10, 'most', false), { unit, countsLeft: false });
    assert.deepEqual(whatItCounts(GB10 * 0.09 * perMb, GB10, 'most'), { unit, countsLeft: true });
  }
  // Some count 1000 MB in a GB. That is close enough to know the unit.
  assert.deepEqual(whatItCounts(9_050, GB10, 'most', false), { unit: 'MB', countsLeft: false });
  // Anything else says nothing for sure.
  for (const counter of [1, 500, 5_000, 40_000]) assert.deepEqual(whatItCounts(counter, GB10, 'unknown', false), {});
  assert.deepEqual(whatItCounts(5_000, GB10, 'most', false), {});
  // Far more than the package in any other unit, so these are bytes.
  assert.deepEqual(whatItCounts(4_000_000_000, GB10, 'unknown', false), { unit: 'B' });
});
