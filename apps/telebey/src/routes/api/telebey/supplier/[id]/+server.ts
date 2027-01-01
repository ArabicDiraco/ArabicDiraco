import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { note } from '$lib/server/securityLog';
import { trySoon } from '$lib/server/simFlow';
import { startOver, suppliersInUse, tryOut } from '$lib/server/supplier';
import { checkWallets } from '$lib/server/supplier/buy';
import { supplierOverview } from '$lib/server/supplier/overview';
import { readPackages } from '$lib/server/supplier/packages';
import { reason } from '$lib/server/supplier/refused';
import { ACCOUNTS, fixedSellers, forgetSupplier, hasAccount, hasKeys, onServer, saveSupplier, sellers, setting, settingsOf, type Account, type Settings } from '$lib/server/supplier/settings';
import { arrangeReports } from '$lib/server/sync';
import { logAudit } from '$lib/server/telebeyStore';

interface Change {
  keys?: Record<string, string>;
  live?: boolean;
  on?: boolean;
  first?: boolean;
  lowCents?: number;
  unit?: Settings['unit'] | '';
  countsLeft?: boolean;
}
const no = (error: string, status = 400) => json({ error }, { status });

/** Connects a supplier, or changes something about it. New keys are tried first, and only saved when the supplier takes them. */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
  const { id } = params;
  if (!hasAccount(id)) return no('Supplier not found.', 404);
  const a: Account = ACCOUNTS[id];
  const body = (await request.json()) as Change;

  const keys: Record<string, string> = {};
  for (const [name, value] of Object.entries(body.keys ?? {})) {
    const field = a.fields.find((f) => f.name === name);
    if (!field) return no('Unknown key.');
    // An empty one means: leave it as it is.
    if (!value.trim()) continue;
    if (onServer(name)) return no(`${field.label} is set on the server, so change it there.`);
    if (field.free ? /[\0-\x1f\x7f]/.test(value) : !/^[\x21-\x7e]+$/.test(value.trim())) return no(`${field.label} has something in it that doesn’t belong there, such as a space. Copy it again.`);
    keys[name] = field.free ? value : value.trim();
  }
  const settings: Partial<Settings> = {};
  if (body.live !== undefined && body.live !== settingsOf(id).live) {
    if (onServer(a.urlKey)) return no(`${a.urlKey} on the server says which account it is, so change it there.`);
    settings.live = body.live;
  }
  if (body.on !== undefined) {
    if (!body.on && fixedSellers().includes(id)) return no(`SUPPLIER on the server says that ${a.label} sells, so change it there.`);
    settings.on = body.on;
  }
  if (body.first) settings.place = Math.min(0, ...sellers().filter(hasAccount).map((x) => settingsOf(x).place)) - 1;
  if (body.lowCents !== undefined) settings.lowCents = Math.round(body.lowCents);
  // Filled in by hand, so the server doesn't have to find it out any more. Empty lets it look again.
  if (body.unit !== undefined) Object.assign(settings, body.unit ? { unit: body.unit, countsLeft: !!body.countsLeft, unitLearned: false } : { unit: undefined, countsLeft: undefined, unitLearned: undefined });

  const connects = Object.keys(keys).length > 0 || settings.live !== undefined || body.on === true;
  if (connects) {
    const live = settings.live ?? settingsOf(id).live;
    const get = (name: string) => (onServer(name) ? setting(name) : name === a.urlKey ? (live ? a.live : a.test) : (keys[name] ?? setting(name)));
    const missing = a.fields.filter((f) => !f.optional && !get(f.name)).map((f) => f.label);
    if (missing.length) return no(`Fill this in too: ${missing.join(', ')}.`);
    try {
      await tryOut(id, get).check!();
    } catch (err) {
      return no(`${a.label} said no, so nothing was saved. ${reason(err)}`);
    }
  }

  await saveSupplier(id, { keys, settings });
  const changed = [...Object.keys(keys), ...Object.entries(settings).filter(([, v]) => typeof v !== 'object').map(([k, v]) => `${k}: ${v ?? 'by itself'}`)].join(', ');
  await logAudit('admin', 'UPDATE_SUPPLIER', id, changed);
  if (Object.keys(keys).length || settings.live !== undefined) await note('supplier.keys', { who: locals.admin!.name, target: a.label, details: { changed } });
  if (connects) {
    startOver();
    void readPackages(id).then(() => trySoon(0.02)).catch((err) => console.error('[supplier]', err));
    void arrangeReports().catch((err) => console.error('[supplier]', err));
    await checkWallets();
  }
  return json(await supplierOverview());
};

/** Takes its keys away. Not while customers still have lines there, because then nobody could look after those. */
export const DELETE: RequestHandler = async ({ params, locals }) => {
  const { id } = params;
  if (!hasAccount(id)) return no('Supplier not found.', 404);
  const { label } = ACCOUNTS[id];
  const lines = (await suppliersInUse()).find((s) => s.id === id)?.lines ?? 0;
  if (lines) return no(`${lines} ${lines === 1 ? 'line' : 'lines'} of customers ${lines === 1 ? 'is' : 'are'} still at ${label}. Stop buying there, and leave the keys until the last one ends.`, 409);
  if (fixedSellers().includes(id)) return no(`SUPPLIER on the server says that ${label} sells, so change it there.`, 409);
  await forgetSupplier(id);
  if (hasKeys(id)) return no(`The keys of ${label} are set on the server, so take them away there.`, 409);
  await logAudit('admin', 'REMOVE_SUPPLIER', id, `The keys of ${label} are gone`);
  await note('supplier.keys', { who: locals.admin!.name, target: label, details: { changed: 'removed' } });
  return json(await supplierOverview());
};
