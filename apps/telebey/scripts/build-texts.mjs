// Collects every site text into src/lib/i18n/catalog.json, grouped by page, for the Admin editor.
// Run `pnpm texts` after changing any wording. It lists texts that have no Arabic yet and exits 1.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'src');
const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.(svelte|ts)$/.test(f) && !f.startsWith('lib/server')).sort();

const NAMES = {
  'lib/components/Header.svelte': 'Menu', 'lib/components/Footer.svelte': 'Footer', 'routes/+page.svelte': 'Home',
  'routes/+error.svelte': 'Error page', 'lib/components/PlanSim.svelte': 'Plan cards', 'lib/components/AccountShell.svelte': 'Account menu',
  'routes/mail/+page.svelte': 'Support', 'routes/homenet/+page.svelte': 'HomeNet', 'routes/activate/+page.svelte': 'Switch on a SIM', 'routes/esim/+page.svelte': 'Add an eSIM',
  'routes/manage-data/+page.svelte': 'Lines and data', 'routes/order-history/+page.svelte': 'Orders', 'routes/billing/+page.svelte': 'Bills',
  'routes/profile/+page.svelte': 'Settings', 'routes/notifications/+page.svelte': 'Notifications', 'lib/components/LineUsage.svelte': 'Lines and data', 'lib/components/UsageHistory.svelte': 'Lines and data', 'lib/components/EsimDetails.svelte': 'Lines and data', 'lib/components/InstallSteps.svelte': 'Switch on a SIM', 'lib/usage.ts': 'Lines and data', 'routes/find-store/+page.svelte': 'Stores', 'routes/shop/[handle]/+page.svelte': 'Product page',
  'lib/data/cities.ts': 'HomeNet', 'lib/components/LiveChatButton.svelte': 'Support',
  'routes/wishlist/+page.svelte': 'Saved items', 'routes/legal/+page.svelte': 'Policies', 'lib/components/AppStoreLink.svelte': 'App', 'lib/components/PlanPicker.svelte': 'Home', 'lib/components/BottomBar.svelte': 'Menu', 'lib/menu.ts': 'Menu', 'lib/components/CountryFinder.svelte': 'Countries', 'lib/countries.ts': 'Countries', 'lib/data/stickers.ts': 'Sticker names'
};
const FIRST = ['Menu', 'Home', 'Plans', 'Plan cards', 'Shop', 'Product page', 'Cart', 'HomeNet', 'Business', 'Community', 'Stickers', 'Support', 'Footer'];
const pageName = (f) => {
  if (NAMES[f]) return NAMES[f];
  if (f.startsWith('lib/cloud/') || f.startsWith('routes/cloud/')) return 'Cloud';
  if (f.startsWith('lib/components/homenet/')) return 'HomeNet';
  if (f.startsWith('lib/components/company/')) return 'Company';
  const m = /^routes\/([\w-]+)\/.*\+page\.svelte$/.exec(f);
  return m ? m[1][0].toUpperCase() + m[1].slice(1).replace(/-/g, ' ') : 'Messages and small texts';
};
const unquote = (s) => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');

const groups = new Map([...FIRST].map((n) => [n, new Set()]));
const add = (page, text) => (groups.get(page) ?? groups.set(page, new Set()).get(page)).add(text);
for (const f of files) {
  const code = readFileSync(resolve(src, f), 'utf8');
  if (f === 'lib/data/stickers.ts') {
    for (const m of code.matchAll(/["']?(?:name|alt)["']?:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) add(pageName(f), unquote(m[1].slice(1, -1)));
    continue;
  }
  if (f === 'lib/i18n/index.ts') {
    for (const m of code.matchAll(/^  tx\('((?:[^'\\]|\\.)*)'\)/gm)) add('Messages and small texts', unquote(m[1]));
    continue;
  }
  for (const m of code.matchAll(/(?:\$t|\btx)\(\s*'((?:[^'\\]|\\.)*)'/g)) add(pageName(f), unquote(m[1]));
}
// Problems the server reports to customers.
for (const t of JSON.parse(readFileSync(resolve(src, 'lib/i18n/server-messages.json'), 'utf8'))) add('Messages and small texts', t);

const catalog = [...groups].filter(([, t]) => t.size).map(([page, t]) => ({ page, texts: [...t] }));
writeFileSync(resolve(src, 'lib/i18n/catalog.json'), JSON.stringify(catalog, null, 1) + '\n');

const ar = JSON.parse(readFileSync(resolve(src, 'lib/i18n/ar.json'), 'utf8'));
const all = [...new Set(catalog.flatMap((g) => g.texts))];
const slots = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
const missing = all.filter((t) => !ar[t]);
const broken = all.filter((t) => ar[t] && slots(t) !== slots(ar[t]));
console.log(`${all.length} texts in ${catalog.length} groups (${relative(root, src)}/lib/i18n/catalog.json)`);
if (missing.length) console.log(`No Arabic yet (${missing.length}):\n${missing.map((t) => JSON.stringify(t)).join('\n')}`);
if (broken.length) console.log(`Different {…} in Arabic:\n${broken.join('\n')}`);
if (missing.length || broken.length) process.exitCode = 1;
