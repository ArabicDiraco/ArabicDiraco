/**
 * Passphrase unlock: PBKDF2-SHA-256 (600,000 iterations, per-wallet random salt) derives the
 * non-extractable AES-GCM key that seals the seed vault. The passphrase lives only in memory for
 * the call that needs it and is never stored or sent anywhere.
 * Adapted from wdk-wallet-web (MIT, © 2026 cryptoyasenka) apps/svelte/src/lib/unlock.ts.
 */
import { deriveAesGcmKey, generateSalt } from '$lib/wallet-core/src/index.js';
import type { StorageAdapter, UnlockProvider } from '$lib/wallet-core/src/index.js';

const UNLOCK_SALT_KEY = 'wdk:unlock:salt:v1';
const ACTIVE_VAULT_CREDENTIAL_KEY = 'wdk:unlock:active-vault:v1';

export class PassphraseUnlock implements UnlockProvider {
  #passphrase: string | null = null;
  constructor(private readonly storage: StorageAdapter) {}

  async #suffix(): Promise<string> {
    let walletIndex = 0;
    try {
      const bytes = await this.storage.get('wdk:active-wallet:v1');
      if (bytes !== null) {
        const n = Number.parseInt(new TextDecoder().decode(bytes), 10);
        if (Number.isSafeInteger(n) && n >= 0) walletIndex = n;
      }
    } catch {
      /* default wallet 0 */
    }
    return walletIndex === 0 ? '' : `:w${walletIndex}`;
  }

  /** Set right before an engine call that needs the key; cleared again by the caller. */
  setPassphrase(passphrase: string | null): void {
    this.#passphrase = passphrase;
  }

  async isEnrolled(): Promise<boolean> {
    return (await this.storage.get(UNLOCK_SALT_KEY + (await this.#suffix()))) !== null;
  }

  async unlock(): Promise<CryptoKey> {
    if (!this.#passphrase) throw new Error('enter your wallet passphrase first');
    const suffix = await this.#suffix();
    let salt = await this.storage.get(UNLOCK_SALT_KEY + suffix);
    if (salt === null) {
      salt = generateSalt();
      await this.storage.set(UNLOCK_SALT_KEY + suffix, salt);
    }
    await this.storage.set(ACTIVE_VAULT_CREDENTIAL_KEY + suffix, new TextEncoder().encode('passphrase'));
    return deriveAesGcmKey(this.#passphrase, salt);
  }
}

/** The engine's CryptoWorker port is not the isolation boundary (the WDK worker is); lock is a no-op. */
export const noopCryptoWorker = {
  deriveAddress: () => Promise.reject(new Error('not used: keys live in the WDK worker')),
  signTransaction: () => Promise.reject(new Error('not used: keys live in the WDK worker')),
  lock: () => Promise.resolve()
};
