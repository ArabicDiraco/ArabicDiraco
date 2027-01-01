// For tests about hours and days. The clock of the site runs ahead by the milliseconds in the file CLOCK, and what it does by the clock,
// such as every hour, comes CLOCK_SPEED times as often. Loaded before the site itself, so the site knows nothing about it.
const { readFileSync } = require('node:fs');

const RealDate = Date;
let ahead = 0;
let looked = 0;
const now = () => {
  const real = RealDate.now();
  if (real - looked > 10) {
    looked = real;
    try { ahead = Number(readFileSync(process.env.CLOCK, 'utf8')) || 0; } catch { /* no file yet */ }
  }
  return real + ahead;
};
globalThis.Date = class Date extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(now()); }
  static now() { return now(); }
};

const speed = Number(process.env.CLOCK_SPEED) || 1;
const sooner = (fn) => Object.assign((work, ms, ...a) => fn(work, ms >= 5_000 ? Math.max(20, ms / speed) : ms, ...a), fn);
if (speed > 1) {
  globalThis.setInterval = sooner(setInterval);
  globalThis.setTimeout = sooner(setTimeout);
}
