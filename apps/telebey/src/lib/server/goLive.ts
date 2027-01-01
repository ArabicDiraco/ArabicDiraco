import { countryDisplayName, evaluateGeoPolicy, loadGeoConfig } from '@arabicdiraco/geo-guard';
import { adminOrigin, countProtected } from './adminDoor';
import { linkReady } from './adminLink';
import { alarmPlaces, alarmsOn } from './alarm';
import { appStoreUrl } from './appStore';
import { backupState } from './backup';
import { authenticClientId, authenticClientSecret } from './authenticAuth';
import { isAuthenticSessionConfigured, siteUrl } from './authenticSession';
import { getCompany } from './company';
import { firewallState } from './firewall';
import { listAreas } from './homes';
import { homenetPackages } from './homenet';
import { mailOn } from './mail';
import { cardPaymentsOn, deliveryCents } from './payments';
import { isSimProduct } from './priceItems';
import { stockCount } from './simFlow';
import { slackMissing } from './slack/bots';
import { isPutAside, sellersNow, suppliersInUse } from './supplier';
import { isEmpty, lowMark, walletOf } from './supplier/buy';
import { reportsUrl } from './supplier/overview';
import { hasList, isChoice, planTable, readAt } from './supplier/packages';
import { ACCOUNTS, hasAccount, onServer, setting } from './supplier/settings';
import { supplierCoverage } from './sync';
import { listCountries, listProducts } from './telebeySiteStore';
import { listPlans, listProfiles } from './telebeyStore';
import { keyIsBeside } from './vault';

export interface Check {
  name: string;
  /** must: without it the site can't open. should: it works, but not as well. */
  state: 'ok' | 'must' | 'should';
  text: string;
  /** The page in Admin where somebody does it. The rest is set on the server. */
  to?: string;
}

const env = (name: string) => (process.env[name] ?? '').trim();
const list = (items: string[], most = 6) => (items.length > most ? `${items.slice(0, most).join(', ')} and ${items.length - most} more` : items.join(', '));

type Source = 'preview' | 'host' | 'header' | 'ip-lookup' | 'local-default';
let bestSource: Source | null = null;
const RANK: Source[] = ['local-default', 'preview', 'ip-lookup', 'header', 'host'];
/** Remembers the best way visitors' countries were found since the server started. */
export function noteSource(source?: Source): void {
  if (source && (!bestSource || RANK.indexOf(source) > RANK.indexOf(bestSource))) bestSource = source;
}

/** 🇳🇱 is NL. */
const codeOf = (flag: string) => [...flag].map((c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65)).join('');

/** Everything somebody has to arrange before customers can come, looked up instead of ticked off. */
export async function goLiveChecks(): Promise<Check[]> {
  const [plans, products, countries, profiles, company, stock, covered, administrators] = await Promise.all([
    listPlans(false), listProducts(false), listCountries(false), listProfiles(), getCompany(), stockCount(), supplierCoverage(), countProtected()
  ]);
  const checks: Check[] = [];
  const add = (name: string, state: Check['state'], text: string, to?: string) => checks.push({ name, state, text, to });

  const site = siteUrl();
  const origin = env('ORIGIN').replace(/\/+$/, '');
  if (!site.startsWith('https://')) add('Web address', 'must', `The site thinks its address is ${site}. Set PUBLIC_SITE_URL and ORIGIN to its https address.`);
  else if (origin && origin !== site) add('Web address', 'must', `PUBLIC_SITE_URL is ${site} and ORIGIN is ${origin}. Make them the same, or forms fail.`);
  else add('Web address', 'ok', site);

  if (!isAuthenticSessionConfigured()) add('Sign in', 'must', 'Set SESSION_SECRET to at least 32 random characters.');
  else if (!authenticClientId() || !authenticClientSecret()) add('Sign in', 'must', 'Nobody can sign in, so nobody can order. Set AUTHENTIC_CLIENT_ID and AUTHENTIC_CLIENT_SECRET.');
  else add('Sign in', 'ok', 'AUTHENTIC is set up.');

  if (keyIsBeside()) add('Key of the data', site.startsWith('https://') ? 'must' : 'should', 'The key that opens the customers’ data lies next to the data, so whoever copies one has both. Set DATA_KEY or DATA_KEY_FILE on the server, and keep a copy somewhere else.');
  else add('Key of the data', 'ok', 'Everything is locked with a key that is kept apart. Keep a copy of it: without it, nobody can open the data or a backup.');

  const b = await backupState();
  const PAGE = '/telebey/backups';
  if (!b.localDb) add('Backups', 'should', 'The database is on another server. Make sure that server makes backups, and tries them.', PAGE);
  else if (!b.places.length) add('Backups', 'must', 'None are made. Set BACKUP_DIR or BACKUP_S3_ENDPOINT on the server, so they have a place somewhere else.', PAGE);
  else if (!b.key) add('Backups', 'must', 'None are made. Make a key for them first.', PAGE);
  else if (b.late) add('Backups', 'must', b.lastGood ? `The last one that worked is from ${b.lastGood.slice(0, 16).replace('T', ' ')} UTC.` : 'None has worked yet.', PAGE);
  else if (b.places.every((p) => p.sameDisk)) add('Backups', 'must', 'They are on the same disk as the site. When that breaks, both are gone.', PAGE);
  else if (!b.lockDays) add('Backups', 'should', 'They are made and checked. Whoever breaks into the server can still remove them. Set BACKUP_LOCK_DAYS and use storage with Object Lock.', PAGE);
  else add('Backups', 'ok', `Made every ${b.hours} hours, opened again to check, and kept for ${b.keepDays} days.`, PAGE);

  const alarms = alarmPlaces();
  if (alarmsOn()) add('Alarms', 'ok', `Go to ${list([...(alarms.mailWorks ? alarms.mail : []), alarms.slack, alarms.hook].filter(Boolean))}. Send a test now and then.`, '/telebey/security');
  else if (alarms.mail.length) add('Alarms', 'must', 'Email is off, so they don’t arrive. Set SMTP_URL and MAIL_FROM.', '/telebey/security');
  else add('Alarms', 'must', 'Nobody hears it when something is wrong. Set SECURITY_EMAIL, or SLACK_CHANNEL_INCIDENTS for Slack.', '/telebey/security');

  if (linkReady()) add('Way in for Admin', 'ok', 'Only Admin’s own server can ask the site for something.');
  else add('Way in for Admin', 'must', 'Give the site and Admin the same ADMIN_LINK_SECRET of at least 32 characters. Without it Admin stays closed on the live site.');
  if (administrators < 2) add('Administrators', 'should', 'Only one administrator has a second step. Let a colleague set one up too, so somebody can help when one of you loses everything.', '/telebey/administrators');
  else add('Administrators', 'ok', `${administrators} administrators have a second step.`, '/telebey/administrators');
  if (adminOrigin()) add('Passkeys', 'ok', `Work on ${adminOrigin()!.origin}.`, '/second-step');
  else add('Passkeys', 'should', 'Off, so administrators only have a code app. Set ADMIN_ORIGIN to the https address of Admin.', '/second-step');

  if (company.name && company.address) add('Company details', 'ok', `${company.name}, ${company.address}`);
  else add('Company details', 'must', 'Customers have to see who they buy from. Fill in the name and address below.');

  const PLANS = '/telebey/plans';
  const SUPPLIERS = '/telebey/supplier';
  const selling = plans.filter((p) => p.kind === 'plan');
  const sellers = sellersNow();
  const working = sellers.flatMap((x) => (x.supplier ? [{ ...x, supplier: x.supplier }] : []));
  const names = working.map((x) => x.supplier.name).join(' and ');
  const unread: string[] = [];
  for (const x of working) if (hasList(x) && !(await readAt(x.id))) unread.push(x.supplier.name);
  if (!selling.length) add('Plans', 'must', 'No plan is on sale.', PLANS);
  else if (unread.length) add('Plans', 'should', `The packages of ${unread.join(' and ')} haven’t been read yet. Look again in a few minutes.`, SUPPLIERS);
  else {
    const rows = working.length ? await planTable() : [];
    const first = (row: (typeof rows)[number]) => row.sellers.find(isChoice);
    const nobody = rows.filter((r) => !first(r)).map((r) => r.name);
    const dear = rows.filter((r) => (first(r)?.costCents ?? -1) >= r.priceCents).map((r) => r.name);
    const unsaid = rows.filter((r) => first(r) && r.sellers.some((c) => isChoice(c) && c.costCents === null)).map((r) => r.name);
    if (nobody.length) add('Plans', 'must', `No supplier has a package for ${list(nobody)}, so nobody can order ${nobody.length > 1 ? 'those' : 'that'}. Pick one yourself, change the countries or the price, or take it off sale.`, SUPPLIERS);
    if (dear.length) add('Plans', 'must', `You lose money on ${list(dear)}, because the package costs as much as you ask for it.`, SUPPLIERS);
    if (!nobody.length && !dear.length) add('Plans', 'ok', `On sale: ${list(selling.map((p) => p.name))}.`, PLANS);
    if (unsaid.length) add('What plans cost you', 'should', `Not known for ${list(unsaid)}. Fill it in, so the cheapest supplier gets each order and the server warns you before you lose money.`, SUPPLIERS);
  }

  const inStock = `In stock: ${stock.physical} SIM cards and ${stock.esim} eSIMs.`;
  for (const { problem } of sellers.filter((x) => !x.supplier)) add('Supplier', 'must', problem, SUPPLIERS);
  const real = working.filter((x) => !x.supplier.test && !x.supplier.unproven);
  for (const { id, supplier: s } of working) {
    if (s.unproven) add('Supplier', 'must', `The connection with ${s.name} is a guess, because its documents weren’t there. Ask ${s.name} for its API documents and a test account, and have the connection checked before anybody pays.`, SUPPLIERS);
    else if (s.test && !real.length) add('Supplier', 'must', `${s.name} is connected. Its eSIMs don’t work on a phone, so switch to the live account.`, SUPPLIERS);
    else if (s.test) add('Supplier', 'should', `${s.name} is connected next to ${real.map((x) => x.supplier.name).join(' and ')}. Customers get nothing from a test account.`, SUPPLIERS);
    else add('Supplier', 'ok', `${s.name} is connected.`, SUPPLIERS);
    if (s.test || s.unproven) continue;

    const key = hasAccount(id) ? ACCOUNTS[id].webhookKey : (s.webhookKey ?? 'SUPPLIER_WEBHOOK_SECRET');
    if (!setting(key) && !onServer('SUPPLIER_WEBHOOK_SECRET')) {
      add(`Reports from ${s.name}`, 'should', `${!hasAccount(id) ? `Set ${key}.` : s.sendReportsTo ? 'The server arranges them once the site has its https address.' : `Give ${s.name} the address ${reportsUrl()}, and fill in the secret you get for it.`} Until then data use is only checked every few minutes.`, SUPPLIERS);
    }
    const money = walletOf(id);
    if (isEmpty(id)) add(`Money at ${s.name}`, 'must', 'There isn’t enough in the wallet, so orders fail. Add money in its partner portal.', SUPPLIERS);
    else if (money && money.cents < lowMark(id)) add(`Money at ${s.name}`, 'should', `Only ${(money.cents / 100).toFixed(2)} ${money.currency} left. Add money in its partner portal.`, SUPPLIERS);
  }
  if (!sellers.length && stock.physical + stock.esim > 0) add('Supplier', 'should', `${inStock} None is connected, so you switch lines on and enter data use by hand.`, SUPPLIERS);
  else if (!sellers.length) add('Supplier', 'must', 'None is connected and there are no SIMs in stock, so you have nothing to deliver.', SUPPLIERS);

  // Lines at a test account never worked on a phone, so nobody misses them.
  for (const left of (await suppliersInUse()).filter((x) => !x.sells && x.lines && !x.id.endsWith('-test'))) {
    const lines = `${left.lines} ${left.lines === 1 ? 'line' : 'lines'} of customers ${left.lines === 1 ? 'is' : 'are'} still at ${left.supplier?.name ?? left.id}`;
    if (left.supplier) add('Earlier supplier', 'ok', `${lines}, and checked there. Leave its keys where they are until the last one ends.`, SUPPLIERS);
    else add('Earlier supplier', 'must', `${lines}, and nobody can check or block them there. ${left.problem}${isPutAside(left.id) ? ' Connect the live account again.' : ''}`, SUPPLIERS);
  }

  const stripe = env('STRIPE_SECRET_KEY');
  if (!stripe) add('Card payment', 'should', 'Off, so you arrange payment with each customer yourself. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and DELIVERY_FEE_CENTS.');
  else if (!cardPaymentsOn()) add('Card payment', 'must', `Still off. Also set ${[!env('STRIPE_WEBHOOK_SECRET') && 'STRIPE_WEBHOOK_SECRET', deliveryCents() === null && 'DELIVERY_FEE_CENTS'].filter(Boolean).join(' and ')}.`);
  else if (/^(sk|rk)_test_/.test(stripe)) add('Card payment', 'must', 'Stripe is in test mode, so no real money comes in. Set the live keys.');
  else add('Card payment', 'ok', 'Stripe takes real payments.');

  if (mailOn()) add('Email', 'ok', `Sent from ${env('MAIL_FROM')}.`);
  else add('Email', 'should', 'Off. Customers hear nothing about bills, data or orders unless they open the site, and can’t confirm their email address. Set SMTP_URL and MAIL_FROM.');

  add('Slack', slackMissing() ? 'should' : 'ok', slackMissing() || 'Every bot can send, and somebody may decide there.', '/telebey/slack');

  const geo = loadGeoConfig();
  const home = geo.allowedRegisterCountries.map(countryDisplayName);
  add('Countries', home.length || !geo.enabled ? 'ok' : 'must', geo.enabled ? `People can order from ${list(home) || 'nowhere'}. Others can look around and join the waiting list.` : 'People can order from every country.', '/system/geo');
  const closed = countries.filter((c) => {
    const code = codeOf(c.flag);
    return /^[A-Z]{2}$/.test(code) && evaluateGeoPolicy(code, '/', 'GET', geo).action === 'block-site';
  });
  if (closed.length) add('Closed countries', 'should', `Your SIMs work in ${list(closed.map((c) => c.name))}, but the site and the app are closed there. A customer who travels there can’t buy data or block a lost SIM.`, '/system/geo');

  if (covered.length) {
    const names = new Set(covered.map((c) => c.country.toLowerCase()));
    const english = new Intl.DisplayNames('en', { type: 'region' });
    const missing = countries.filter((c) => {
      const code = codeOf(c.flag);
      return !names.has(c.name.toLowerCase()) && !(/^[A-Z]{2}$/.test(code) && names.has((english.of(code) ?? '').toLowerCase()));
    });
    if (missing.length) add('Coverage', 'must', `The site says your SIMs work in ${list(missing.map((c) => c.name))}. ${names || 'Your supplier'} ${working.length > 1 ? 'don’t' : 'doesn’t'} list them.`, '/telebey/catalog');
    else add('Coverage', 'ok', `${names || 'Your supplier'} ${working.length > 1 ? 'cover' : 'covers'} every country on the site.`);
  } else if (working.length && !unread.length) add('Coverage', 'should', `${names} ${working.length > 1 ? 'don’t' : 'doesn’t'} tell the site where the SIMs work. Check yourself that they work in every country on the site.`, '/telebey/catalog');

  if (bestSource === 'header') add('Where visitors are', 'ok', 'Your host tells the site which country a visitor is in.');
  else if (bestSource === 'ip-lookup') add('Where visitors are', 'should', 'The site asks ipwho.is for every new visitor, which is slow and can fail. Put the site behind Cloudflare, which tells it.');
  else add('Where visitors are', 'must', `The site can’t see where visitors come from, so it lets everyone order as if they were in ${countryDisplayName(geo.primaryCountry)}. Put it behind Cloudflare, or a proxy that sends x-forwarded-for.`);

  const header = env('ADDRESS_HEADER');
  if (header) add('Firewall', 'ok', `On. Visitors are told apart by ${header}.`, '/telebey/firewall');
  else if (firewallState().sureOfAddresses) add('Firewall', 'ok', 'On. Visitors come straight to the server.', '/telebey/firewall');
  else add('Firewall', 'must', 'On, but visitors can lie about their internet address, so nobody can be shut out. Behind Cloudflare, set ADDRESS_HEADER to cf-connecting-ip.', '/telebey/firewall');

  const goods = products.filter((p) => !isSimProduct(p));
  if (goods.length && goods.every((p) => p.stock <= 0)) add('Shop', 'should', 'Every product is out of stock. Enter what you have, or take them off sale.', '/telebey/catalog');
  else if (goods.length) add('Shop', 'ok', `In stock: ${goods.filter((p) => p.stock > 0).length} of ${goods.length} products.`, '/telebey/catalog');

  const [areas, homenet] = await Promise.all([listAreas(), homenetPackages()]);
  const inAreas = areas.filter((a) => a.status === 'open');
  const HOME = '/telebey/home-internet';
  if (!homenet.length && !inAreas.length) add('HomeNet', 'should', 'Not on sale. Whoever checks an address gets in line, and hears it by itself. Add a HomeNet package with a price, and open the areas where it works.', HOME);
  else if (!homenet.length) add('HomeNet', 'must', 'Areas are open, but there is no HomeNet package with a price, so nobody can order.', '/telebey/plans');
  else if (!inAreas.length) add('HomeNet', 'must', 'There is a package, but no area is open, so everybody waits.', HOME);
  else if (plans.some((p) => p.kind === 'homenet' && p.profileId === 'prof-fwa') && profiles.some((p) => p.id === 'prof-fwa' && p.title === 'HomeNet FWA 1Gbps')) {
    add('HomeNet', 'must', 'A package uses the example speed. Make a network profile with what your network really gives, and use that.', '/telebey/router');
  } else add('HomeNet', 'ok', `Open in ${list(inAreas.map((a) => a.name || a.city))}.`, HOME);

  if (appStoreUrl()) add('iPhone app', 'ok', appStoreUrl());
  else add('iPhone app', 'should', 'The site says it is coming soon. Set APP_STORE_URL once it is in the App Store.');
  return checks;
}
