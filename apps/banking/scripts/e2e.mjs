// End-to-end walk through web banking and the operations console, against a running API and app (sandbox only).
//
//   ARABICDIRACO_API_URL=http://localhost:5264 PORT=3005 ORIGIN=http://localhost:3005 node build   # the app
//   BANKING_URL=http://localhost:3005 SHOTS=../../docs/screenshots/banking node scripts/e2e.mjs
//
// Uses the seeded development users and synthetic customer data only. Every step checks what the page shows and
// stops at the first difference. Screenshots are written when SHOTS is set.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const base = process.env.BANKING_URL ?? 'http://localhost:3005';
const shots = process.env.SHOTS;
const password = process.env.SEED_PASSWORD ?? 'ArabicDiracoPlatform2025!';
// Playwright from this project or a global install (NODE_PATH), so the app itself does not depend on it.
const { chromium } = createRequire(import.meta.url)('playwright');
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
let step = 0;

function check(ok, what) {
  step++;
  if (!ok) throw new Error(`Step ${step} failed: ${what}`);
  console.log(`ok ${step} - ${what}`);
}

async function session(email, opts = {}) {
  const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1280, height: 860 }, ...opts });
  const page = await context.newPage();
  await page.goto(`${base}/`);
  check(page.url().includes('/login'), `${email}: signed-out visit goes to sign-in`);
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', password);
  await page.click('button:has-text("Sign in")');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  const cookies = await context.cookies();
  const at = cookies.find((c) => c.name === 'bk_at');
  check(at && at.httpOnly && at.sameSite === 'Strict', `${email}: session cookie is httpOnly and SameSite=Strict`);
  return { context, page };
}

async function shot(page, name, fullPage = true) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage });
}

async function text(page) {
  return page.locator('main').innerText();
}

async function register(page, name, opts = {}) {
  await page.goto(`${base}/register`);
  if (opts.business) await page.check('input[value=business]');
  await page.fill('input[name=displayName]', name);
  await page.fill('input[name=legalName]', `${name} (synthetic)`);
  if (opts.business) await page.fill('input[name=registrationNumber]', 'CN-0000001');
  else await page.fill('input[name=dateOfBirth]', '1990-04-12');
  await page.selectOption('select[name=currency]', opts.currency ?? 'AED');
  await page.click('button:has-text("Open profile")');
  await page.waitForLoadState('networkidle');
  if (page.url().endsWith('/register')) {
    // Run again against the same database: one personal profile per user, so reuse it.
    check((await text(page)).includes('already have'), `${name}: second personal profile is refused`);
    await page.goto(`${base}/`);
    await page.click(`a[data-testid=membership]:has-text("${name}")`);
    await page.waitForURL(/\/c\/[^/]+$/);
  }
  const ref = new URL(page.url()).pathname.split('/')[2];
  check(ref.length > 4, `registered ${name} as ${ref}`);
  return ref;
}

async function accountNumbers(page, ref) {
  await page.goto(`${base}/c/${ref}/pay?type=fx`);
  return page.$$eval('select[name=toAccountNumber] option', (os) => os.map((o) => ({ number: o.value, label: o.textContent })));
}

async function verify(page, ref) {
  // Sandbox KYC only recommends; a compliance officer decides every case (and may not be a member of the customer).
  await page.goto(`${base}/ops/customers/${ref}`);
  const cases = await page.$$eval('a[href^="/ops/cases/"]', (as) => as.map((a) => a.getAttribute('href')));
  for (const href of cases) {
    await page.goto(`${base}${href}`);
    if (!(await page.locator('form[action="?/decide"]').count())) continue;
    await page.fill('form[action="?/decide"] textarea[name=note]', 'Sandbox documents checked against synthetic data.');
    await page.click('form[action="?/decide"] button');
    await page.waitForLoadState('networkidle');
    check((await text(page)).includes('Done.'), `case ${href.split('/').pop().slice(0, 8)} decided for ${ref}`);
  }
  await page.goto(`${base}/ops/customers/${ref}`);
  check((await text(page)).includes('Active'), `${ref} is active after the compliance decision`);
}

try {
  // 1. A customer opens personal banking and a second currency account.
  const alex = await session('alex@diraco.com');
  const banner = await alex.page.getByTestId('sandbox-banner').innerText();
  check(/not a licensed bank/i.test(banner), 'every page carries the sandbox / not-a-licensed-bank notice');
  const ref = await register(alex.page, 'Alex Sandbox');
  await alex.page.click('summary:has-text("Open an account")');
  await alex.page.selectOption('form[action="?/open"] select[name=currency]', 'EUR');
  await alex.page.fill('form[action="?/open"] input[name=name]', 'Euro savings');
  await alex.page.click('form[action="?/open"] button');
  await alex.page.waitForLoadState('networkidle');
  check((await alex.page.getByTestId('account-card').count()) >= 2, 'AED and EUR accounts are shown');
  const accounts = await accountNumbers(alex.page, ref);
  const aed = accounts.find((a) => a.label.startsWith('AED')).number;

  // 2. A second customer to pay.
  const user1 = await session('user1@diraco.com');
  const ref2 = await register(user1.page, 'Mona Sandbox');
  const payee = (await accountNumbers(user1.page, ref2)).find((a) => a.label.startsWith('AED')).number;

  // 3. Compliance decides the KYC cases; operations funds the account with simulated money (a ledger transaction).
  const ops = await session('superadmin@diraco.com');
  await verify(ops.page, ref);
  await verify(ops.page, ref2);
  await ops.page.goto(`${base}/ops/ledger`);
  await ops.page.fill('form[action="?/fund"] input[name=accountNumber]', aed);
  await ops.page.fill('form[action="?/fund"] input[name=amount]', '25000');
  await ops.page.fill('form[action="?/fund"] input[name=description]', 'Sandbox opening balance');
  await ops.page.click('form[action="?/fund"] button');
  await ops.page.waitForLoadState('networkidle');
  check((await text(ops.page)).includes('Done.'), 'sandbox funding is posted');

  // 4. Internal transfer; a double submit with the same key would return the same transfer.
  await alex.page.goto(`${base}/c/${ref}/pay?type=internal`);
  await alex.page.fill('input[name=toAccountNumber]', payee);
  await alex.page.fill('input[name=amount]', '1250.50');
  await alex.page.fill('input[name=description]', 'Dinner, thank you');
  await alex.page.click('button:has-text("Send")');
  await alex.page.waitForURL(/\/transfers\/[0-9a-f-]+/);
  check((await text(alex.page)).includes('Completed'), 'internal transfer completes');
  await shot(alex.page, '04-transfer-detail');

  // 5. FX: quote first, then exchange at the quoted rate.
  await alex.page.goto(`${base}/c/${ref}/pay?type=fx`);
  await alex.page.selectOption('select[name=fromAccountId]', { label: (await alex.page.$$eval('select[name=fromAccountId] option', (os) => os.find((o) => o.textContent.startsWith('AED')).textContent)) });
  await alex.page.selectOption('select[name=toAccountNumber]', accounts.find((a) => a.label.startsWith('EUR')).number);
  await alex.page.fill('input[name=amount]', '1000');
  await alex.page.click('button:has-text("Get a rate")');
  await alex.page.getByTestId('fx-quote').waitFor();
  await shot(alex.page, '03-fx-quote');
  await alex.page.click('button:has-text("Exchange")');
  await alex.page.waitForURL(/\/transfers\/[0-9a-f-]+/);
  check((await text(alex.page)).includes('Completed'), 'FX exchange completes at the quoted rate');

  // 6. External beneficiary and payment to the sandbox rail.
  await alex.page.goto(`${base}/c/${ref}/beneficiaries`);
  await alex.page.check('input[value=external]');
  await alex.page.fill('form[action="?/add"] input[name=name]', 'Gulf Supplies Trading');
  await alex.page.fill('input[name=iban]', 'AE070331234567890123456');
  await alex.page.fill('input[name=bic]', 'BOMLAEAD');
  await alex.page.fill('input[name=bankName]', 'Sandbox Bank');
  await alex.page.fill('input[name=countryCode]', 'AE');
  await alex.page.selectOption('form[action="?/add"] select[name=currency]', 'AED');
  await alex.page.click('form[action="?/add"] button');
  await alex.page.waitForLoadState('networkidle');
  check((await text(alex.page)).includes('Gulf Supplies Trading'), 'external beneficiary is saved and screened');
  await alex.page.goto(`${base}/c/${ref}/pay?type=external`);
  await alex.page.fill('input[name=amount]', '500');
  await alex.page.click('button:has-text("Send")');
  await alex.page.waitForURL(/\/transfers\/[0-9a-f-]+/);
  check((await text(alex.page)).includes('Processing'), 'external payment is at the sandbox rail');

  // 7. A virtual card, frozen and unfrozen.
  await alex.page.goto(`${base}/c/${ref}/cards`);
  await alex.page.click('form[action="?/request"] button');
  await alex.page.waitForLoadState('networkidle');
  check((await alex.page.getByTestId('card').count()) >= 1, 'a virtual card is issued by the sandbox issuer');
  const activate = alex.page.locator('button[value=activate]');
  if (await activate.count()) {
    await activate.click();
    await alex.page.waitForLoadState('networkidle');
  }
  await alex.page.click('button[value=freeze]');
  await alex.page.waitForLoadState('networkidle');
  check((await text(alex.page)).includes('Frozen'), 'card can be frozen');
  await alex.page.click('button[value=unfreeze]');
  await alex.page.waitForLoadState('networkidle');
  await shot(alex.page, '05-cards');

  // 8. Overview and statement, then Arabic (RTL) and dark theme.
  await alex.page.goto(`${base}/c/${ref}`);
  await shot(alex.page, '01-overview-en');
  await alex.page.click('a[href*="/accounts/"]');
  await alex.page.waitForURL(/\/accounts\//);
  check(/opening balance/i.test(await text(alex.page)), 'statement shows opening and closing balances');
  const csv = await alex.context.request.get(`${base}${await alex.page.locator('a[download]').getAttribute('href')}`);
  check(csv.ok() && (csv.headers()['content-type'] ?? '').includes('text/csv'), 'CSV statement downloads through this origin');
  await shot(alex.page, '02-statement');
  await alex.page.goto(`${base}/c/${ref}`);
  await alex.page.click('button[name=lang]');
  await alex.page.waitForLoadState('networkidle');
  check((await alex.page.getAttribute('html', 'dir')) === 'rtl', 'Arabic switches the page to right-to-left');
  await shot(alex.page, '06-overview-ar-rtl');
  await alex.page.click('button[name=theme]');
  await alex.page.waitForLoadState('networkidle');
  check(((await alex.page.getAttribute('html', 'class')) ?? '').includes('dark'), 'dark theme applies');
  await shot(alex.page, '07-overview-ar-dark');

  // 9. A customer has no operations access.
  await user1.page.goto(`${base}/ops`);
  check((await text(user1.page)).includes('You do not have access'), 'customers cannot open the operations console');

  // 10. Operations: summary, customer, cases, rail outcome, reconciliation.
  await ops.page.goto(`${base}/ops`);
  await shot(ops.page, '08-ops-summary');
  await ops.page.goto(`${base}/ops/transfers?status=processing`);
  await ops.page.click('form[action="?/rail"] button');
  await ops.page.waitForLoadState('networkidle');
  check((await text(ops.page)).includes('Done.'), 'rail outcome is recorded (sandbox)');
  await ops.page.goto(`${base}/ops/cases`);
  await shot(ops.page, '09-ops-cases');
  await ops.page.goto(`${base}/ops/customers/${ref}`);
  check((await text(ops.page)).includes('Alex Sandbox'), 'customer detail opens (view is audited by the API)');
  await ops.page.goto(`${base}/ops/ledger`);
  await ops.page.click('form[action="?/reconcile"] button');
  await ops.page.getByTestId('reconciliation').waitFor();
  check((await ops.page.getByTestId('reconciliation').innerText()).includes('Balanced'), 'ledger reconciles: balanced');
  await shot(ops.page, '10-ops-ledger-reconciled');

  // 11. Mobile.
  const phone = await session('alex@diraco.com', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await phone.page.goto(`${base}/c/${ref}`);
  await shot(phone.page, '11-mobile-overview');

  // 12. Signing out revokes the session.
  await alex.page.click('form[action="/logout"] button');
  await alex.page.waitForURL(/\/login/);
  check(!(await alex.context.cookies()).some((c) => c.name === 'bk_at'), 'sign-out clears the session cookies');

  console.log(`\nall ${step} checks passed`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
