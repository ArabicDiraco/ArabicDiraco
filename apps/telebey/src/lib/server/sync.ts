import { building } from '$app/environment';
import { siteUrl } from './authenticSession';
import { inTurn } from './inTurn';
import { keepToPlan, recordLine, tryAgain } from './simFlow';
import { ask, seemsDown, sellerOf, sellersNow, startOver, supplier, type Seller } from './supplier';
import { checkWallets } from './supplier/buy';
import { inBackground } from './supplier/pace';
import { countryCode, hasList, nameOf, packagesOf, readOldLists } from './supplier/packages';
import { ACCOUNTS, hasAccount, onServer, readAgain, saveSupplier, setting, settingsOf } from './supplier/settings';
import { listCountries } from './telebeySiteStore';
import { getSim, listSims, type ApiSim } from './telebeyStore';
import { checkEndings } from './usage';

/** How often every line is checked with the supplier. SYNC_MINUTES, at least 1. */
export const syncMinutes = () => Math.max(1, Number(process.env.SYNC_MINUTES) || 15);
let running: Promise<{ checked: number; failed: number }> | null = null;
let lastRun: { at: string; checked: number; failed: number } | null = null;
export const lastSync = () => lastRun;

/** Who to ask about a line, if it is worth asking. An eSIM nobody switched on yet counts when it can go live by itself. */
async function toAsk(s: ApiSim): Promise<Seller | null> {
  const unused = s.status === 'assigned' && s.simType === 'esim';
  if (s.status !== 'active' && s.status !== 'pending' && !unused) return null;
  const from = await sellerOf(s.iccid);
  return !from?.supplier || (unused && !from.supplier.switchesOnItself) ? null : from;
}

/** Asks the supplier about one line and saves the answer. False when it didn't work out. */
async function refresh(sim: ApiSim): Promise<boolean> {
  lastAsked.set(sim.id, Date.now());
  const got = await ask('usage', sim.iccid, (s) => s.line(sim.iccid));
  return got && (await recordLine(got.value)) ? keepToPlan(sim.id) : false;
}

const lastAsked = new Map<string, number>();
/**
 * Every line in use. Suppliers side by side, and the lines of one supplier one after another so it isn't flooded. When there are more than fit
 * before the next round, the rest comes first then. A second call joins the one that is running.
 */
export function syncAll() {
  running ??= (async () => {
    try {
      startOver();
      await readAgain();
      // Somebody paid for what failed before, so that doesn't wait behind a thousand lines.
      const [done] = await Promise.all([inBackground(checkLines), tryAgain().catch((err) => console.error('[supplier]', err))]);
      if (done.checked || supplier()) lastRun = { at: new Date().toISOString(), ...done };
      await checkEndings();
      return done;
    } finally {
      running = null;
    }
  })();
  return running;
}
export const isSyncing = (): boolean => !!running;

async function checkLines(): Promise<{ checked: number; failed: number }> {
  let checked = 0;
  let failed = 0;
  await arrangeReports();
  const until = Date.now() + syncMinutes() * 60_000;
  const lines = new Map<string, ApiSim[]>();
  const sims = (await listSims()).sort((a, b) => (lastAsked.get(a.id) ?? 0) - (lastAsked.get(b.id) ?? 0));
  for (const sim of sims) {
    const from = await toAsk(sim);
    if (from) lines.set(from.id, [...(lines.get(from.id) ?? []), sim]);
  }
  const known = new Set(sims.map((s) => s.id));
  for (const id of lastAsked.keys()) if (!known.has(id)) lastAsked.delete(id);
  await Promise.all([checkWallets(), readOldLists(), ...[...lines].map(async ([id, mine]) => {
    for (const sim of mine) {
      if (Date.now() > until) break;
      checked++;
      if (seemsDown(id) || !(await refresh(sim))) failed++;
    }
  })]);
  return { checked, failed };
}

const reports = inTurn();
/** Has suppliers send their reports to this site, where the server can arrange that itself. Nobody can be reached at http or localhost. */
export const arrangeReports = (): Promise<void> => reports(async () => {
  if (!siteUrl().startsWith('https://')) return;
  const url = `${siteUrl()}/api/supplier/webhook`;
  for (const { id, supplier: s } of sellersNow()) {
    if (!s?.sendReportsTo || !hasAccount(id)) continue;
    const { webhookKey } = ACCOUNTS[id];
    // Whoever set the secret on the server did it by hand.
    if (onServer(webhookKey) || onServer('SUPPLIER_WEBHOOK_SECRET')) continue;
    const ours = settingsOf(id).endpoint;
    const have = setting(webhookKey) !== '';
    if (have && ours?.url === url && Date.now() - (arrangedAt.get(id) ?? 0) < 86_400_000) continue;
    const got = await ask('reports', '', (x) => x.sendReportsTo!(url, ours?.ref ?? '', have), '', id);
    if (!got) continue;
    arrangedAt.set(id, Date.now());
    const { ref, secret } = got.value;
    if (secret || ref !== ours?.ref || url !== ours?.url) await saveSupplier(id, { settings: { endpoint: { ref, url } }, ...(secret && { keys: { [webhookKey]: secret } }) });
  }
});
const arrangedAt = new Map<string, number>();

const asked = new Map<string, number>();
/** A member pulling to refresh. The supplier is asked at most once a minute per line. */
export async function refreshLines(sims: ApiSim[]): Promise<void> {
  const now = Date.now();
  for (const [id, at] of asked) if (now - at > 60_000) asked.delete(id);
  const due = sims.filter((s) => !asked.has(s.id)).slice(0, 10);
  for (const s of due) asked.set(s.id, now);
  await Promise.all(due.map(async (s) => ((await toAsk(s)) ? refresh(s) : false)));
}

const waiting = new Map<string, NodeJS.Timeout>();
const checkedAt = new Map<string, number>();
/** After a report from the supplier. Reports come in bursts, so a line is checked at most twice a minute, always after the last one. */
export function refreshSoon(iccids: string[]): void {
  for (const iccid of iccids) {
    if (waiting.has(iccid)) continue;
    const delay = Math.max(1000, (checkedAt.get(iccid) ?? 0) + 30_000 - Date.now());
    waiting.set(iccid, setTimeout(async () => {
      waiting.delete(iccid);
      checkedAt.set(iccid, Date.now());
      try {
        const sim = await getSim(iccid);
        if (sim && sim.iccid === iccid && (await toAsk(sim))) await refresh(sim);
      } catch (err) {
        console.error('[sync]', err);
      }
    }, delay).unref());
  }
}

let started = false;
export function startSync(): void {
  if (building || started) return;
  started = true;
  const run = () => void syncAll().catch((err) => console.error('[sync]', err));
  setTimeout(run, 10_000).unref();
  setInterval(run, syncMinutes() * 60_000).unref();
}

const coverage = new Map<string, { at: number; items: { country: string; networks: string[] }[] }>();
const HALF_A_DAY = 12 * 3_600_000;
/** Countries and networks as the suppliers list them, all of them together. Empty without a supplier. */
export async function supplierCoverage(): Promise<{ country: string; networks: string[] }[]> {
  const sellers = sellersNow().filter((s) => s.supplier);
  const lists = await Promise.all(sellers.map(async (seller) => {
    const { id, supplier: s } = seller;
    if (hasList(seller)) {
      return (await packagesOf(id)).filter((p) => !p.gone).flatMap((p) => p.countries.map((c) => ({ country: nameOf(c), networks: p.countries.length === 1 ? (p.networks ?? []) : [] })));
    }
    if (!s!.coverage) return [];
    let kept = coverage.get(id);
    if (!kept || Date.now() - kept.at > HALF_A_DAY) {
      const got = await ask('coverage', '', (x) => x.coverage!(), '', id);
      // After a failure, try again in ten minutes and keep the old list until then.
      kept = got ? { at: Date.now(), items: got.value } : { at: Date.now() - HALF_A_DAY + 600_000, items: kept?.items ?? [] };
      coverage.set(id, kept);
    }
    return kept.items;
  }));
  // The site can have another name for a country than the list it is on.
  const ours = new Map((await listCountries(true)).map((c) => [countryCode(c.name, c.flag), c.name]));
  const all = new Map<string, Set<string>>();
  for (const { country: said, networks } of lists.flat()) {
    const country = ours.get(countryCode(said)) ?? said;
    all.set(country, new Set([...(all.get(country) ?? []), ...networks]));
  }
  return [...all].map(([country, networks]) => ({ country, networks: [...networks] })).sort((a, b) => a.country.localeCompare(b.country));
}
