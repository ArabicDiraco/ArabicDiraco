/**
 * Browser side of the Diraco Pay wallet: one controller per signed-in user and environment.
 * Holds the engine (wallet-core + the WDK worker), the passphrase unlock, the per-environment
 * IndexedDB storage and the non-secret preferences (wallet and account names, token list).
 * Nothing here talks to the Diraco backend: keys, seed and balances stay in the browser.
 */
import { createWalletEngine } from '$lib/wallet-core/src/index.js';
import type { ActivityItem, Asset, Balance, ChainId, EarnMarket, FeeQuote, SwapOrder, SwapQuote, TxResult, WalletEngine } from '$lib/wallet-core/src/index.js';
import { assetKey, buildNetwork, type NetworkDef, type NetworkMode, type WalletSettings } from './networks';
import { IndexedDbStorage, walletDbName } from './storage';
import { PassphraseUnlock, noopCryptoWorker } from './unlock';
import { createHistoryProvider } from './history';

const PREFS = 'diraco:prefs:v1';

export interface WalletPrefs {
  walletNames: Record<number, string>;
  accountNames: Record<string, string>; // `${wallet}:${account}`
  accountCounts: Record<number, number>; // accounts shown per wallet
  customTokens: Asset[];
  hiddenTokens: string[]; // assetKey
  autoLockMinutes: number;
}
const DEFAULT_PREFS: WalletPrefs = { walletNames: {}, accountNames: {}, accountCounts: {}, customTokens: [], hiddenTokens: [], autoLockMinutes: 10 };

export const MIN_PASSPHRASE = 10;

export class WalletController {
  readonly net: NetworkDef;
  readonly storage: IndexedDbStorage;
  readonly #unlock: PassphraseUnlock;
  readonly engine: WalletEngine;
  prefs: WalletPrefs = DEFAULT_PREFS;
  unlocked = false;

  private constructor(readonly mode: NetworkMode, settings: WalletSettings, userId: string) {
    this.net = buildNetwork(mode, settings);
    this.storage = new IndexedDbStorage(walletDbName(userId, mode));
    this.#unlock = new PassphraseUnlock(this.storage);
    this.engine = createWalletEngine(
      { storage: this.storage, crypto: noopCryptoWorker, unlock: this.#unlock },
      { chains: this.net.chains, assets: this.net.assets, historyProvider: createHistoryProvider(this.net) }
    );
  }

  static async open(mode: NetworkMode, settings: WalletSettings, userId: string): Promise<WalletController> {
    const c = new WalletController(mode, settings, userId);
    c.prefs = { ...DEFAULT_PREFS, ...(await c.storage.getJson<Partial<WalletPrefs>>(PREFS, {})) };
    c.engine.setAssets(c.assets());
    return c;
  }

  /** Every asset the user sees: the network's defaults (minus hidden ones) plus added tokens. */
  assets(): Asset[] {
    const custom = this.prefs.customTokens.filter((t) => this.net.chains[t.chain]);
    return [...this.net.assets, ...custom].filter((a) => !this.prefs.hiddenTokens.includes(assetKey(a)));
  }

  async savePrefs(p: Partial<WalletPrefs>): Promise<void> {
    this.prefs = { ...this.prefs, ...p };
    await this.storage.setJson(PREFS, this.prefs);
    this.engine.setAssets(this.assets());
  }

  /** Run one engine call with the passphrase set, then forget the passphrase again. */
  async #withPass<T>(passphrase: string, fn: () => Promise<T>): Promise<T> {
    this.#unlock.setPassphrase(passphrase);
    try {
      return await fn();
    } finally {
      this.#unlock.setPassphrase(null);
    }
  }

  hasWallet = () => this.engine.hasWallet();

  async create(passphrase: string): Promise<string> {
    if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use at least ${MIN_PASSPHRASE} characters.`);
    const { seedPhrase } = await this.#withPass(passphrase, () => this.engine.createWallet());
    await this.unlock(passphrase);
    return seedPhrase;
  }

  async import(seedPhrase: string, passphrase: string): Promise<void> {
    if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use at least ${MIN_PASSPHRASE} characters.`);
    const words = seedPhrase.trim().toLowerCase().split(/\s+/).join(' ');
    await this.#withPass(passphrase, () => this.engine.importWallet(words));
    await this.unlock(passphrase);
  }

  async unlock(passphrase: string): Promise<void> {
    await this.#withPass(passphrase, () => this.engine.unlock());
    this.unlocked = true;
  }

  async lock(): Promise<void> {
    await this.engine.lock();
    this.unlocked = false;
  }

  exportSeed(passphrase: string): Promise<string> {
    return this.#withPass(passphrase, () => this.engine.exportSeedPhrase());
  }

  /* wallets (independent seeds) and accounts (HD indexes of one seed) */
  walletCount = () => this.engine.getWalletCount();
  activeWallet = () => this.engine.getActiveWallet();
  activeAccount = () => this.engine.getActiveAccount();
  walletName = (w: number) => this.prefs.walletNames[w] ?? (w === 0 ? 'Main wallet' : `Wallet ${w + 1}`);
  accountName = (w: number, a: number) => this.prefs.accountNames[`${w}:${a}`] ?? `Account ${a + 1}`;
  accountCount = (w: number) => Math.max(1, this.prefs.accountCounts[w] ?? 1);

  async switchWallet(w: number): Promise<void> {
    await this.engine.setActiveWallet(w);
    this.unlocked = false;
  }
  async addWallet(): Promise<number> {
    const w = await this.engine.addWallet();
    this.unlocked = false;
    return w;
  }
  async addAccount(): Promise<number> {
    const w = await this.activeWallet();
    const n = this.accountCount(w);
    await this.savePrefs({ accountCounts: { ...this.prefs.accountCounts, [w]: n + 1 } });
    await this.engine.setActiveAccount(n);
    return n;
  }
  setAccount = (a: number) => this.engine.setActiveAccount(a);

  async addresses(account?: number): Promise<Partial<Record<ChainId, string>>> {
    const idx = account ?? (await this.activeAccount());
    const out: Partial<Record<ChainId, string>> = {};
    for (const chain of Object.keys(this.net.chains) as ChainId[]) out[chain] = await this.engine.getAddress(chain, idx);
    return out;
  }

  balances = (): Promise<readonly Balance[]> => this.engine.getBalances();
  activity = (asset?: Asset): Promise<readonly ActivityItem[]> => this.engine.getActivity(asset);
  quote = (asset: Asset, to: string, amount: bigint): Promise<FeeQuote> => this.engine.quoteSend({ asset, to, amount });
  send = (asset: Asset, to: string, amount: bigint): Promise<TxResult> => this.engine.send({ asset, to, amount });

  /* DeFi: the worker builds and checks every call itself (see wallet-core/src/wdk/defi.ts) */
  quoteSwap = (from: Asset, to: Asset, amount: bigint, slippageBps: number): Promise<SwapQuote> => this.engine.quoteSwap({ from, to, amount, slippageBps });
  swap = (order: SwapOrder): Promise<TxResult> => this.engine.swap(order);
  approve = (asset: Asset, amount: bigint, use: 'swap' | 'earn'): Promise<TxResult> => this.engine.approve(asset, amount, use);
  earnMarkets = (chain: ChainId): Promise<readonly EarnMarket[]> => this.engine.getEarnMarkets(chain);
  supply = (asset: Asset, amount: bigint): Promise<TxResult> => this.engine.supply(asset, amount);
  withdraw = (asset: Asset, amount: bigint, all: boolean): Promise<TxResult> => this.engine.withdraw(asset, amount, all);

  async addToken(t: Asset): Promise<void> {
    const key = assetKey(t);
    if (this.assets().some((a) => assetKey(a) === key)) return this.savePrefs({ hiddenTokens: this.prefs.hiddenTokens.filter((k) => k !== key) });
    const isDefault = this.net.assets.some((a) => assetKey(a) === key);
    await this.savePrefs({
      customTokens: isDefault ? this.prefs.customTokens : [...this.prefs.customTokens, t],
      hiddenTokens: this.prefs.hiddenTokens.filter((k) => k !== key)
    });
  }
  async removeToken(t: Asset): Promise<void> {
    const key = assetKey(t);
    await this.savePrefs({
      customTokens: this.prefs.customTokens.filter((a) => assetKey(a) !== key),
      hiddenTokens: this.net.assets.some((a) => assetKey(a) === key) ? [...this.prefs.hiddenTokens, key] : this.prefs.hiddenTokens
    });
  }

  /** Remove every wallet of this environment from this browser (the recovery phrase restores it). */
  async resetDevice(): Promise<void> {
    await this.lock();
    await this.storage.destroy();
  }

  explorerTx(chain: ChainId, hash: string): string | null {
    const e = this.net.info[chain]?.explorer;
    return e ? e.tx + hash : null;
  }
}
