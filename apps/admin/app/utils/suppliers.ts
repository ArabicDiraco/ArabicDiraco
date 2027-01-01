/** What the site says on GET /api/telebey/supplier. Prices are in US cents. */
export interface SupplierState {
  /** “Zetexa and Firsty”, or null when nobody is connected. */
  name: string | null;
  /** The suppliers whose keys can be filled in here. */
  accounts: SupplierAccount[];
  /** Everybody else we buy from. Their keys are only on the server. */
  onServer: { id: string; name: string; problem: string; unproven: boolean; basis: string; reports: boolean; reportsKey: string }[];
  /** Everybody we buy from now, the first choice first. Without a list, its packages can only be typed. */
  sellers: { id: string; name: string; hasList: boolean }[];
  /** Lines of customers at each supplier. One that we don't buy from any more keeps the lines it has. */
  lines: { id: string; name: string; lines: number; sells: boolean; problem: string }[];
  everyMinutes: number;
  /** In how many countries what they sell works. 0 when nobody says so. */
  countries: number;
  lastSync: { at: string; checked: number; failed: number } | null;
  syncing: boolean;
  plans: PlanPackages[];
  buying: 'cheapest' | 'order';
  providers: { id: string; label: string; mode: string; envKeys: string[]; configured: boolean; active: boolean; proven: boolean; basis: string }[];
  spn: { customSpn: string; verified: boolean; testCity: string; requiredCarriers: string[]; notice: string };
  log: SupplierStep[];
}

export interface SupplierAccount {
  id: string;
  label: string;
  basis: string;
  sells: boolean;
  place: number;
  /** SUPPLIER on the server says that we buy here. */
  fixed: boolean;
  live: boolean;
  /** The server says which account it is. */
  liveOnServer: boolean;
  connected: boolean;
  problem: string;
  fields: { name: string; label: string; hint?: string; secret?: boolean; optional?: boolean; onServer: boolean; filled: boolean; value: string }[];
  lines: number;
  /** Lines of customers at the live account, while the test account is connected. */
  left: number;
  wallet: { cents: number; currency: string; at: string } | null;
  empty: boolean;
  lowCents: number;
  tellsMoney: boolean;
  reports: { url: string; ready: boolean; byItself: boolean; reachable: boolean; last: string | null };
  packages: { count: number; readAt: string | null; reading: boolean };
  /** Only for a supplier that doesn't say what its data counter counts. */
  counter: { unit: '' | 'B' | 'KB' | 'MB' | 'GB'; countsLeft: boolean | null; learned: boolean } | null;
  cantBlock: string;
}

export interface PackageChoice {
  supplier: string;
  code: string;
  name: string;
  dataMb: number | null;
  days: number | null;
  costCents: number | null;
  /** The supplier says what it costs. Otherwise somebody has to fill it in. */
  saysCost: boolean;
  /** By a person, and not by the server. */
  picked: boolean;
}
export interface NoPackage {
  supplier: string;
  problem: string;
  /** What comes close, and why it won’t do. */
  hints: { code: string; name: string; costCents: number | null; why: string }[];
  /** Somebody chose not to buy it there. */
  notHere?: boolean;
}
export const isPackage = (c: PackageChoice | NoPackage): c is PackageChoice => 'code' in c;

export interface PlanPackages {
  id: string;
  name: string;
  kind: 'plan' | 'topup';
  dataLabel: string;
  days: number;
  priceCents: number;
  /** In the order in which they get the order. */
  sellers: (PackageChoice | NoPackage)[];
}

export interface SupplierStep {
  id: string; action: string; target: string; supplier: string; ok: boolean; handled: boolean; workedLater: boolean; tries: number; message: string; ms: number; createdAt: string;
  /** Nobody knows whether it was bought, so only a person can say so. */
  unclear: boolean;
}

/** “10 GB, 30 days”, or less when a supplier doesn't say it. */
export function packageSize(mb: number | null, days: number | null): string {
  const data = mb === null ? '' : mb < 0 ? 'Unlimited data' : mb >= 1024 ? `${Number((mb / 1024).toFixed(1))} GB` : `${mb} MB`;
  return [data, days ? `${days} ${days === 1 ? 'day' : 'days'}` : ''].filter(Boolean).join(', ');
}
