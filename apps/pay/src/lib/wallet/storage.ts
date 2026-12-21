/**
 * Browser storage for the wallet: one IndexedDB database per Diraco user AND per environment
 * (local / testnet / mainnet), so environments never share a seed, token list or history.
 * Only opaque encrypted vault blobs and non-secret preferences are stored; nothing goes to the
 * Diraco backend. Adapted from wdk-wallet-web (MIT, © 2026 cryptoyasenka) apps/svelte/src/lib/storage.ts.
 */
import type { StorageAdapter } from '$lib/wallet-core/src/index.js';
import type { NetworkMode } from './networks';

const DB_VERSION = 1;
const STORE = 'kv';

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export const walletDbName = (userId: string, mode: NetworkMode) => `diraco-wallet:${mode}:${userId}`;

export class IndexedDbStorage implements StorageAdapter {
  #dbPromise: Promise<IDBDatabase> | null = null;
  constructor(readonly name: string) {}

  #db(): Promise<IDBDatabase> {
    this.#dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(this.name, DB_VERSION);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
      };
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      open.onerror = () => reject(open.error ?? new Error('IndexedDB open failed'));
    });
    return this.#dbPromise;
  }

  close(): void {
    const pending = this.#dbPromise;
    this.#dbPromise = null;
    void pending?.then((db) => db.close(), () => {});
  }

  async #store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.#db()).transaction(STORE, mode).objectStore(STORE);
  }

  async get(key: string): Promise<Uint8Array | null> {
    const value = await promisify<unknown>((await this.#store('readonly')).get(key));
    if (value == null) return null;
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    throw new Error('corrupt storage entry: expected bytes');
  }

  async set(key: string, value: Uint8Array): Promise<void> {
    await promisify((await this.#store('readwrite')).put(value, key));
  }

  async remove(key: string): Promise<void> {
    await promisify((await this.#store('readwrite')).delete(key));
  }

  /** Non-secret JSON preferences (token list, wallet names, settings). */
  async getJson<T>(key: string, fallback: T): Promise<T> {
    const b = await this.get(key);
    if (!b) return fallback;
    try {
      return JSON.parse(new TextDecoder().decode(b)) as T;
    } catch {
      return fallback;
    }
  }
  async setJson(key: string, value: unknown): Promise<void> {
    await this.set(key, new TextEncoder().encode(JSON.stringify(value)));
  }

  /** Delete this environment's whole wallet database from this browser. */
  async destroy(): Promise<void> {
    this.close();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(this.name);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('could not delete wallet data'));
      req.onblocked = () => resolve();
    });
  }
}
