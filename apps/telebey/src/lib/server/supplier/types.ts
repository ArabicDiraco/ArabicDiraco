/** What a supplier knows about one line. Leave out what it doesn't say: nothing here is ever guessed. */
export interface SupplierLine {
  iccid: string;
  status?: 'pending' | 'active' | 'blocked';
  /** Used in the current package, in MB. */
  usedMb?: number;
  /** In place of usedMb, for a supplier whose counter doesn't start again with every package: its counter now, in MB. Telebey works out what a package used from that. */
  monthMb?: number;
  /** Allowance of the current package, in MB. -1 is unlimited. */
  limitMb?: number;
  expiresAt?: string;
  country?: string;
  network?: string;
  /** When the supplier measured this. */
  measuredAt?: string;
  /** Use per UTC day and country, if the supplier keeps it. It replaces what is saved from the first of these days on. */
  days?: { day: string; country: string; usedMb: number }[];
}

export interface Money {
  cents: number;
  /** Such as USD. */
  currency: string;
}

/** A package the supplier sells. packages.ts finds the right one for each plan. */
export interface SupplierPlan {
  code: string;
  name: string;
  /** -1 is unlimited. */
  dataMb: number;
  /** Null when it doesn't end. */
  days: number | null;
  /** ISO codes of the countries where it works. */
  countries: string[];
  region?: string;
  networks?: string[];
  /** What we pay. Left out when the supplier doesn't say. */
  cost?: Money;
  recurring?: boolean;
  /** Other conditions, such as fair use. */
  note?: string;
}

export interface NewEsim {
  iccid: string;
  activationCode: string;
  imsi?: string;
  msisdn?: string;
  /** Only when the phone may ask for it. Most eSIMs bring it along themselves, and then customers don't see one. */
  apn?: string;
}

/** One thing to buy. It stays the same however often it is tried, so nothing is bought twice. See book.ts. */
export interface Purchase {
  key: string;
  /** How often somebody said no before. A supplier that repeats its old answer needs another key after that. */
  refusals: number;
  /** An earlier try may have worked after all, so look first. */
  again: boolean;
  orderRef: string;
  /** What was in the wallet just before, and what it should cost. */
  beforeCents: number | null;
  costCents: number | null;
  askedAt: string;
  /** Writes down what has to be known when the server stops halfway. */
  keep(what: { orderRef?: string; packageRef?: string; beforeCents?: number; costCents?: number }): Promise<void>;
}

/**
 * One eSIM or SIM supplier. Each supplier gets its own file next to http.ts, and a line in index.ts.
 *
 * Throw when the supplier refuses or can't be reached. When buying, throw `Unclear` if it may have worked after all, and `NotReady` if it did
 * and the supplier is still busy. After anything else it counts as not bought, and another supplier may be asked.
 */
export interface Supplier {
  name: string;
  /** A test account. Its eSIMs don't work on a phone. */
  test?: boolean;
  /** Written without the supplier's own documents, so nobody knows whether it works. Admin and Go Live say so. */
  unproven?: boolean;
  /** An eSIM goes live when the customer installs it, without anybody asking for it. */
  switchesOnItself?: boolean;
  /** Why it can't block a line when we ask. Then somebody has to do it there, and Admin says so. */
  cantBlock?: string;
  /** The setting its reports are checked with. SUPPLIER_WEBHOOK_SECRET when it doesn't say. */
  webhookKey?: string;
  /** Throws when the keys aren't right. For trying them out before they are saved. */
  check?(): Promise<unknown>;
  line(iccid: string): Promise<SupplierLine>;
  /** `dataMb` is what the plan holds, for a supplier without packages. -1 is unlimited. */
  activate(iccid: string, packageCode: string, dataMb: number): Promise<'active' | 'pending'>;
  setBlocked(iccid: string, blocked: boolean): Promise<void>;
  /** A renewal or a top-up. A supplier without packages has `limit`. */
  addPackage?(iccid: string, packageCode: string, purchase: Purchase): Promise<void>;
  /** Which of its packages for these countries and regions can go on this eSIM, when that isn't all of them. */
  fits?(iccid: string, countries: string[], regions: string[]): Promise<Set<string>>;
  /**
   * For a supplier that bills by use and has no packages or end dates. A line may use up to this much on its month counter, in MB. -1 is no
   * limit, and 0 stops the line because its plan is over or used up. `wasStopped` lets a line go on that was stopped this way, and only then:
   * a line that is off for another reason stays off. Telebey says all this again after every check.
   */
  limit?(iccid: string, monthMb: number, wasStopped: boolean): Promise<void>;
  newEsim(packageCode: string, purchase: Purchase, dataMb: number): Promise<NewEsim>;
  /** Gets the money back for an eSIM that nobody ever used. Without this, the eSIM of a cancelled order is blocked. */
  refund?(iccid: string): Promise<void>;
  /** What is left in the wallet, for a supplier that is paid beforehand and says so. */
  balance?(): Promise<Money>;
  /** For a supplier without `plans`. Otherwise the countries of its packages count. */
  coverage?(): Promise<{ country: string; networks: string[] }[]>;
  /** What the supplier sells, for suppliers that can list it. `countries` are the ones we need, for a supplier that lists them one by one. */
  plans?(countries: string[]): Promise<SupplierPlan[]>;
  /**
   * Has reports sent to this address, for a supplier where the server can arrange that itself. `ours` is what it is known by there, from an
   * earlier time. Gives a new secret, or none when the one we have is still right.
   */
  sendReportsTo?(url: string, ours: string, haveSecret: boolean): Promise<{ ref: string; secret?: string }>;
  /** Lines in a webhook call, or a way to find which lines to check again. Null when the signature is wrong. */
  readWebhook(body: string, headers: Headers): SupplierLine[] | { changed(): Promise<string[]> } | null;
}

/** How a supplier reads its settings. */
export type Get = (name: string) => string;
