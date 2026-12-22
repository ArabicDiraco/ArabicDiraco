/**
 * Typed error surface for the wallet engine.
 *
 * Apps switch on these (e.g. show "unlock" UI on `WalletLockedError`, a phase
 * banner on `PhaseNotImplementedError`) so no caller has to string-match
 * `message`. Every throw path in the engine uses one of these.
 */

/** Base class for every error this package throws. */
export class WalletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
    // Restore prototype chain across the ES5 `extends Error` gap so
    // `instanceof` works after transpilation/bundling.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** A wallet already exists in storage; refuse to clobber existing key material. */
export class WalletExistsError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "WalletExistsError";
  constructor() {
    super("a wallet already exists in this storage; refusing to overwrite it");
  }
}

/** No wallet has been created or imported into this storage yet. */
export class NoWalletError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "NoWalletError";
  constructor() {
    super("no wallet found in storage; create or import one first");
  }
}

/** An operation needs the wallet unlocked, but it is locked. */
export class WalletLockedError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "WalletLockedError";
  constructor() {
    super("wallet is locked; call unlock() first");
  }
}

/** The provided BIP-39 seed phrase did not validate. */
export class InvalidSeedPhraseError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "InvalidSeedPhraseError";
  constructor() {
    super("invalid BIP-39 seed phrase");
  }
}

/** A chain was requested that this build is not configured for. */
export class UnsupportedChainError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "UnsupportedChainError";
  constructor(chain: string) {
    super(`chain "${chain}" is not configured in this build`);
  }
}

/** An asset/operation combination this build cannot serve (e.g. token on BTC). */
export class UnsupportedAssetError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "UnsupportedAssetError";
  constructor(detail: string) {
    super(`unsupported asset operation: ${detail}`);
  }
}

/**
 * An address handed to the engine is not well-formed for its chain. Defense in
 * depth: the watch-only UI already validates, but the core must not pass an
 * arbitrary/malformed string to a balance reader (a network call keyed on it),
 * so `getBalancesForAddress` rejects it here too.
 */
export class InvalidAddressError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "InvalidAddressError";
  constructor(chain: string, address: string) {
    super(`address "${address}" is not valid for chain "${chain}"`);
  }
}

/**
 * The active HD account index handed to `setActiveAccount` is not a
 * non-negative safe integer. This is the one BIP-44 dimension the UI exposes
 * ("Account #N"); a fractional/negative/NaN value is a caller bug, surfaced as
 * a typed error the account-switcher UI can guard instead of string-matching.
 */
export class InvalidAccountIndexError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "InvalidAccountIndexError";
  constructor(index: number) {
    super(`account index must be a non-negative integer, got ${index}`);
  }
}

/**
 * The wallet index handed to `setActiveWallet` is not an existing wallet — not
 * a non-negative safe integer, or out of range (0 ≤ index < walletCount).
 * Wallets are discrete vaults (each its own BIP-39 seed), unlike HD accounts
 * (unlimited, derived from one seed), so an out-of-range wallet has no vault to
 * select — surfaced as a typed error the wallet-switcher UI can guard instead
 * of string-matching. Sibling of `InvalidAccountIndexError`.
 */
export class InvalidWalletIndexError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "InvalidWalletIndexError";
  constructor(index: number) {
    super(`wallet index must be an existing wallet (0 ≤ integer < count), got ${index}`);
  }
}

/**
 * Vault decryption failed: wrong unlock credential, or a tampered/corrupt
 * blob (AES-GCM auth tag mismatch). Deliberately does not echo the cause —
 * callers should treat every failure as "wrong passphrase / corrupt vault".
 */
export class VaultDecryptError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "VaultDecryptError";
  constructor() {
    super("could not decrypt the vault: wrong unlock credential or corrupt data");
  }
}

/** The stored vault blob is not in a format this build understands. */
export class VaultFormatError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "VaultFormatError";
  constructor() {
    super("vault blob is malformed or has an unsupported version");
  }
}

/**
 * A method that is part of the frozen public contract but is delivered in a
 * later phase. The contract is intentionally complete from day one so apps can
 * compile against it; this error makes the phase boundary explicit at runtime
 * instead of silently returning empty/wrong data.
 */
export class PhaseNotImplementedError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "PhaseNotImplementedError";
  readonly phase: number;
  constructor(method: string, phase: number) {
    super(`${method}() is implemented in phase ${phase} (see docs/ARCHITECTURE.md → Phasing)`);
    this.phase = phase;
  }
}

/* ---- Diraco Pay additions: user-meaningful send failures ---------------
 * The worker deliberately hides foreign (non-WalletError) messages, so a
 * failed send used to surface only as "unexpected error". wdk-core now maps
 * the common, safe-to-show cases onto these typed errors. */

/** The account cannot cover the amount plus the network fee. */
export class InsufficientFundsError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "InsufficientFundsError";
  constructor() {
    super("not enough funds to cover the amount and the network fee");
  }
}

/** The chain's node could not be reached (RPC down, offline, blocked). */
export class NetworkUnavailableError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "NetworkUnavailableError";
  constructor() {
    super("the network could not be reached; nothing was sent");
  }
}

/** The fee would exceed the wallet's configured maximum, so it refused to sign. */
export class FeeLimitError extends WalletError {
  // Diraco Pay: a fixed name, so it survives minification and the worker edge.
  override name = "FeeLimitError";
  constructor() {
    super("the network fee is above this wallet's safety limit; nothing was sent");
  }
}

/** No Uniswap pool can make this trade (or the amount is too small or too large for it). */
export class NoSwapRouteError extends WalletError {
  override name = "NoSwapRouteError";
  constructor() {
    super("there is no market for this swap; nothing was sent");
  }
}

/** The market no longer gives the agreed minimum, so the wallet refused to sign. */
export class PriceMovedError extends WalletError {
  override name = "PriceMovedError";
  constructor() {
    super("the price moved; nothing was sent");
  }
}

/** The contract is not (or no longer) allowed to take the token for this action. */
export class ApprovalNeededError extends WalletError {
  override name = "ApprovalNeededError";
  constructor() {
    super("this token must be approved first; nothing was sent");
  }
}

/** The chain included the transaction but it failed; only the network fee was spent. */
export class TransactionFailedError extends WalletError {
  override name = "TransactionFailedError";
  constructor() {
    super("the transaction failed on the chain; only the network fee was spent");
  }
}
