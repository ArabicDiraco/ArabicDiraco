/**
 * Public contract for the headless WDK wallet engine.
 *
 * Design rules (enforced in CI):
 *  - This package never imports a UI framework.
 *  - `@tetherto/*` is imported ONLY under `src/wdk/` (alpha-churn containment).
 *  - All host capabilities (storage, crypto isolation, unlock) enter as injected
 *    ports, so the engine is unit-testable with in-memory fakes and reusable by
 *    the Next.js app, a browser extension, and an eCommerce checkout unchanged.
 */

export type ChainId =
  | "bitcoin"
  | "ethereum"
  | "polygon"
  | "arbitrum"
  | "plasma"
  | "solana"
  /** Diraco Pay addition: TRON (TRX + TRC-20) via @tetherto/wdk-wallet-tron. */
  | "tron"
  /** Diraco Pay addition: BNB Chain and Base (EVM). */
  | "bnb"
  | "base";

export interface Asset {
  /**
   * Phase-2 contract refinement (additive, backward-compatible): `"ETH"` was
   * added so EVM gas is representable honestly in `FeeQuote.feeAsset` — gas
   * for a USDT/XAU₮ transfer is paid in ETH, not in the token. `"POL"`
   * (Polygon PoS) and `"XPL"` (Plasma) follow the same rule for the extra EVM
   * nets: each chain pays gas in its own native coin, never in the token.
   * `"SOL"` is the same rule for Solana — a Solana fee (incl. an SPL USD₮
   * transfer) is paid in SOL, never in the token. No consumer does an
   * exhaustive switch on this union, so widening it does not break apps
   * compiled against the Phase-1 surface.
   */
  /**
   * Diraco Pay change: widened to `string` so USDC, TRX and user-added tokens
   * (token management) are representable. Known symbols are still the norm.
   */
  readonly symbol: string;
  /** Optional display name (e.g. "USD Coin"); user-added tokens carry one. */
  readonly name?: string;
  readonly chain: ChainId;
  /** Contract address for tokens; undefined for native BTC. */
  readonly token?: string;
  readonly decimals: number;
}

/** Minor units (satoshi / token base units) as bigint — never float money. */
export type Amount = bigint;

export interface Balance {
  readonly asset: Asset;
  readonly amount: Amount;
  /**
   * Set true when this chain's balance read failed (RPC/reader error) so the
   * rest of the portfolio can still load. The amount is then 0n as a
   * placeholder and the UI shows an honest "unavailable", never a fake zero.
   * Omitted (not `false`) on success, per exactOptionalPropertyTypes.
   */
  readonly unavailable?: boolean;
}

export interface TxIntent {
  readonly asset: Asset;
  readonly to: string;
  readonly amount: Amount;
}

export interface FeeQuote {
  readonly fee: Amount;
  readonly feeAsset: Asset;
}

/**
 * Optional transaction-speed preference — a higher tier pays a higher network
 * fee for faster confirmation. Only **Bitcoin** honors it in this build (it maps
 * to WDK's `confirmationTarget`: fewer target blocks ⇒ faster ⇒ higher fee).
 * ERC-20 token transfers (USDT/XAU₮) and Solana expose no fee knob in the alpha
 * WDK SDK, so the preference is accepted but ignored there — the quote is the
 * network's own estimate. `undefined` ⇒ the WDK/network default, unchanged
 * (so every existing caller behaves exactly as before).
 */
export type FeePreference = "slow" | "normal" | "fast";

export interface TxResult {
  readonly hash: string;
  readonly chain: ChainId;
}

export interface ActivityItem {
  readonly hash: string;
  readonly asset: Asset;
  readonly amount: Amount;
  readonly direction: "in" | "out";
  readonly timestamp: number;
  readonly status: "pending" | "confirmed" | "failed";
  /** Diraco Pay addition: confirmations reported by the chain/indexer, when known. */
  readonly confirmations?: number;
  /** Diraco Pay addition: the other side of the transfer, when known. */
  readonly counterparty?: string;
  /** Diraco Pay addition: what the transaction did, when it was not a plain transfer. */
  readonly kind?: "swap" | "supply" | "withdraw";
  /** Diraco Pay addition: for a swap, what was bought (`amount` is the guaranteed minimum). */
  readonly bought?: { readonly asset: Asset; readonly amount: Amount };
}

/* ---- Diraco Pay addition: DeFi ----------------------------------------- */

export interface SwapRequest {
  readonly from: Asset;
  readonly to: Asset;
  readonly amount: Amount;
  /** Accepted price change between quote and execution, in 1/100 of a percent (50 = 0.5%). */
  readonly slippageBps: number;
}

/** What gets signed: sell exactly `amount`, receive at least `minOut` or nothing happens. */
export interface SwapOrder {
  readonly from: Asset;
  readonly to: Asset;
  readonly amount: Amount;
  readonly minOut: Amount;
  /** Uniswap v3 encoded route. */
  readonly path: string;
}

export interface SwapQuote extends SwapOrder {
  readonly amountOut: Amount;
  /** Pool fees on the route, in 1/1,000,000 (3000 = 0.3%); already part of `amountOut`. */
  readonly poolFees: readonly number[];
  /** How much this trade moves the price, in 1/100 of a percent; null when it can't be measured. */
  readonly priceImpactBps: number | null;
  /** The router must first be allowed to take exactly `amount` of the sold token. */
  readonly needsApproval: boolean;
  /** Estimated network fee in the chain's native coin (including the approval, if needed). */
  readonly fee: Amount;
}

export interface EarnMarket {
  readonly asset: Asset;
  /** The account's deposit including interest so far. */
  readonly supplied: Amount;
  /** Current yearly rate as a fraction (0.04 = 4%). It changes all the time. */
  readonly apy: number;
  /** What the market can pay out right now; the rest is lent to borrowers. */
  readonly available: Amount;
  readonly canSupply: boolean;
  readonly canWithdraw: boolean;
}

/* ---- Injected host ports (the testability + reuse seam) ---------------- */

/** Opaque encrypted blob persistence. IndexedDB in apps, Map in tests. */
export interface StorageAdapter {
  get(key: string): Promise<Uint8Array | null>;
  set(key: string, value: Uint8Array): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * Crypto isolation boundary. In apps this is a Web Worker; the seed never
 * crosses to the caller — only signing/derivation *intents* do.
 * See docs/SECURITY.md for the honest limits of this on the web.
 */
export interface CryptoWorker {
  deriveAddress(chain: ChainId, index: number): Promise<string>;
  signTransaction(chain: ChainId, unsignedTx: Uint8Array): Promise<Uint8Array>;
  /** Wipe decrypted key material from the worker. */
  lock(): Promise<void>;
}

/** WebAuthn/passkey (preferred) or passphrase. Returns the vault wrapping key. */
export interface UnlockProvider {
  unlock(): Promise<CryptoKey>;
  isEnrolled(): Promise<boolean>;
}

export interface WalletEngineDeps {
  storage: StorageAdapter;
  crypto: CryptoWorker;
  unlock: UnlockProvider;
}

/* ---- Engine surface consumed by every app ------------------------------ */

export interface WalletEngine {
  createWallet(): Promise<{ seedPhrase: string }>;
  importWallet(seedPhrase: string): Promise<void>;
  hasWallet(): Promise<boolean>;
  unlock(): Promise<void>;
  lock(): Promise<void>;

  /**
   * Multi-account over ONE seed. Every wallet derives unlimited accounts from
   * the single BIP-39 seed at distinct BIP-44 indices (`getAccount(chain, N)`
   * in WDK terms) — no extra seed, no extra vault. `setActiveAccount` selects
   * which account `getBalances` / `getActivity` / `quoteSend` / `send` act on;
   * the selection is non-secret and persists across lock/unlock and reload
   * (default `0`, so a Phase-1 single-account wallet keeps working unchanged).
   * `getAddress(chain, index?)` stays explicit-index for an account-LIST UI
   * ("show me account N's address") independent of the active selection.
   */
  setActiveAccount(index: number): Promise<void>;
  getActiveAccount(): Promise<number>;

  /**
   * Multi-wallet per user. A "wallet" is one INDEPENDENT BIP-39 seed in its
   * own encrypted vault — distinct from an "account" (an HD index within one
   * seed). Wallet 0 is the original single-wallet storage layout unchanged
   * (zero migration), so a pre-multi-wallet user keeps working as-is.
   *
   * `addWallet()` allocates the next empty wallet slot, makes it active, and
   * ends the current unlocked session (a different wallet is a different seed
   * → it must be unlocked on its own); the caller then populates that slot via
   * `createWallet()` / `importWallet()` (which target the active slot) and
   * `unlock()`. `getWalletCount()` is how many wallets actually exist;
   * `setActiveWallet()` switches between existing wallets (also ending the
   * session — re-unlock required). Each wallet has its OWN active-account
   * selection and its OWN activity log (fully isolated). The active-wallet
   * selection is non-secret and persists across reload (default `0`).
   */
  getWalletCount(): Promise<number>;
  getActiveWallet(): Promise<number>;
  setActiveWallet(index: number): Promise<void>;
  addWallet(): Promise<number>;

  getAddress(chain: ChainId, index?: number): Promise<string>;
  getBalances(): Promise<readonly Balance[]>;

  /**
   * Watch-Only read. Balances for an EXTERNALLY-SUPPLIED address, via the same
   * seedless, address-derived public-data path as `getBalances()` — but the
   * address is the input, not derived from an unlocked seed. So this works with
   * NO wallet, NO vault, and NO unlock: it never constructs or touches a signer.
   * `opts.chains` restricts which configured chains' assets are queried (the
   * watch-only UI is EVM-first and passes the watched chain). Assets on chains
   * this build did not configure are silently omitted, exactly like
   * `getBalances()`.
   */
  getBalancesForAddress(
    address: string,
    opts?: { readonly chains?: readonly ChainId[] },
  ): Promise<readonly Balance[]>;

  getActivity(asset?: Asset): Promise<readonly ActivityItem[]>;

  /**
   * Diraco Pay addition (token management): replace the asset list the
   * engine reads balances/history for. Non-secret; the host persists it.
   */
  setAssets(assets: readonly Asset[]): void;
  getAssets(): readonly Asset[];

  quoteSend(intent: TxIntent, feePreference?: FeePreference): Promise<FeeQuote>;
  send(intent: TxIntent, feePreference?: FeePreference): Promise<TxResult>;

  /** Diraco Pay addition: swap through Uniswap v3 and earn through Aave v3 (EVM chains). */
  quoteSwap(request: SwapRequest): Promise<SwapQuote>;
  swap(order: SwapOrder): Promise<TxResult>;
  /** Allow exactly `amount` for one swap or deposit; resolves when the chain has confirmed it. */
  approve(asset: Asset, amount: Amount, use: "swap" | "earn"): Promise<TxResult>;
  getEarnMarkets(chain: ChainId): Promise<readonly EarnMarket[]>;
  supply(asset: Asset, amount: Amount): Promise<TxResult>;
  /** `all` empties the deposit, interest included; `amount` is then only used for the local history. */
  withdraw(asset: Asset, amount: Amount, all?: boolean): Promise<TxResult>;

  /**
   * Diraco Pay addition (backup): decrypt and return the active wallet's
   * recovery phrase. Asks the UnlockProvider for the key again (the user
   * re-enters the passphrase), so it is only reachable on an explicit request.
   * This is the one deliberate path where the phrase reaches the page.
   */
  exportSeedPhrase(): Promise<string>;

  /** Add a passkey-encrypted vault slot while keeping the passphrase slot intact. */
  reencrypt(newKey: CryptoKey): Promise<void>;
}

export type CreateWalletEngine = (deps: WalletEngineDeps) => WalletEngine;
