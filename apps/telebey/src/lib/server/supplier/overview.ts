import { siteUrl } from '../authenticSession';
import { isSyncing, lastSync, supplierCoverage, syncMinutes } from '../sync';
import { purchasesOf } from './book';
import { isEmpty, lowMark, walletOf } from './buy';
import { providerCatalog, sellersNow, spnStatus, supplier, supplierLog, supplierName, supplierProblem, suppliersInUse } from './index';
import { buying, hasList, isReading, packagesOf, planTable, readAt } from './packages';
import { ACCOUNTS, accountOf, activeSupplier, fixedSellers, hasAccount, hasKeys, lastReport, onServer, sellers, setting, settingsOf, type Account, type AccountId } from './settings';

/** Where suppliers send their reports. */
export const reportsUrl = (): string => `${siteUrl()}/api/supplier/webhook`;

async function accountState(id: AccountId, lines: Map<string, number>) {
  const a: Account = ACCOUNTS[id];
  const now = sellers();
  const had = settingsOf(id);
  const keys = hasKeys(id);
  const s = keys ? supplier(id) : null;
  const other = accountOf(id) === 'live' ? 'test' : 'live';
  const list = s && hasList({ id, supplier: s, problem: '' }) ? (await packagesOf(id)).filter((p) => !p.gone).length : 0;
  return {
    id,
    label: a.label,
    basis: providerCatalog().find((p) => p.id === id)!.basis,
    /** Customers get their eSIMs here. */
    sells: now.includes(id),
    place: now.indexOf(id),
    /** SUPPLIER on the server says so, and then it can't be switched off here. */
    fixed: fixedSellers().includes(id),
    live: accountOf(id) === 'live',
    liveOnServer: onServer(a.urlKey),
    connected: !!s,
    problem: keys ? supplierProblem(id) : '',
    fields: a.fields.map((f) => ({ ...f, onServer: onServer(f.name), filled: setting(f.name) !== '', value: f.secret ? '' : setting(f.name) })),
    lines: lines.get(id) ?? 0,
    /** Lines of customers at the live account, while the test account is connected. */
    left: other === 'live' ? (lines.get(`${id}-live`) ?? 0) : 0,
    wallet: walletOf(id),
    empty: isEmpty(id),
    lowCents: lowMark(id),
    /** Whether it says what is in the wallet, and what its packages cost. */
    tellsMoney: id === 'zetexa',
    reports: { url: reportsUrl(), ready: setting(a.webhookKey) !== '' || onServer('SUPPLIER_WEBHOOK_SECRET'), byItself: !a.fields.some((f) => f.name === a.webhookKey), reachable: siteUrl().startsWith('https://'), last: lastReport(id) },
    packages: { count: list, readAt: await readAt(id), reading: isReading(id) },
    counter: id === 'zetexa' ? { unit: had.unit ?? '', countsLeft: had.countsLeft ?? null, learned: !!had.unitLearned } : null,
    cantBlock: s?.cantBlock ?? ''
  };
}

/** Everybody else we buy from. Their keys are only on the server, so Admin just says how it is. */
const onlyOnServer = () => sellersNow().filter((s) => !hasAccount(s.id)).map((s) => {
  const key = s.supplier?.webhookKey ?? 'SUPPLIER_WEBHOOK_SECRET';
  return { id: s.id, name: supplierName(s.id), problem: s.problem, unproven: !!s.supplier?.unproven, basis: providerCatalog().find((p) => p.id === s.id)?.basis ?? '', reports: setting(key) !== '', reportsKey: key };
});

/** Everything on Admin > Suppliers. */
export async function supplierOverview() {
  const [inUse, covered, table, how, log] = await Promise.all([suppliersInUse(), supplierCoverage(), planTable(), buying(), supplierLog()]);
  const lines = new Map(inUse.map((s) => [s.id, s.lines]));
  const key = supplier()?.webhookKey ?? 'SUPPLIER_WEBHOOK_SECRET';
  // Only a person can say that something wasn't bought after all.
  const unclear = new Set<string>();
  for (const l of log) if (!l.ok && !l.handled && l.ref && (await purchasesOf(l.ref)).some((p) => p.state === 'unclear')) unclear.add(l.id);
  return {
    name: sellersNow().flatMap((s) => s.supplier?.name ?? []).join(' and ') || null,
    accounts: await Promise.all((Object.keys(ACCOUNTS) as AccountId[]).map((id) => accountState(id, lines))),
    onServer: onlyOnServer(),
    /** Lines of customers at each supplier. One that doesn't sell any more keeps the lines it has. */
    lines: inUse.map((s) => ({ id: s.id, name: s.supplier?.name ?? supplierName(s.id), lines: s.lines, sells: s.sells, problem: s.problem })),
    unproven: sellersNow().some((s) => s.supplier?.unproven),
    activeProviderId: activeSupplier() || null,
    problem: supplierProblem(),
    everyMinutes: syncMinutes(),
    webhook: setting(key) !== '',
    webhookKey: key,
    lastSync: lastSync(),
    syncing: isSyncing(),
    countries: covered.length,
    providers: providerCatalog(),
    /** Who we buy from now, the first choice first. Without a list, its packages can only be typed. */
    sellers: sellersNow().map((s) => ({ id: s.id, name: supplierName(s.id), hasList: hasList(s) })),
    plans: table,
    buying: how,
    spn: spnStatus(),
    log: log.map((l) => ({ ...l, unclear: unclear.has(l.id) }))
  };
}
