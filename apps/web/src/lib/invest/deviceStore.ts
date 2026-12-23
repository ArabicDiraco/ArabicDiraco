import { get, writable } from 'svelte/store';
import { openAccount, readAccount, settle, type DeviceAccount } from './deviceAccount';

/** The practice account of this browser. Null until something is bought or practice money is added. */
const KEY = 'arabicdiraco_practice';
const EVERY_MS = 10_000;

export const deviceAccount = writable<DeviceAccount | null>(null);

const read = () => {
  try {
    return readAccount(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};

/** Changes the account and keeps it. False when this browser doesn't let websites keep anything. */
export function changeDevice(step: (account: DeviceAccount) => DeviceAccount): boolean {
  // Another tab may have changed it since.
  const next = step(settle(read() ?? get(deviceAccount) ?? openAccount()));
  deviceAccount.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function forgetDevice(): void {
  deviceAccount.set(null);
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Reads the account and keeps its orders up to date while a page shows it. Returns how to stop. */
export function watchDevice(): () => void {
  const follow = () => {
    if (document.visibilityState !== 'visible') return;
    if (read()) changeDevice((a) => a);
  };
  const other = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) deviceAccount.set(read());
  };
  deviceAccount.set(read());
  follow();
  const timer = setInterval(follow, EVERY_MS);
  document.addEventListener('visibilitychange', follow);
  window.addEventListener('storage', other);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', follow);
    window.removeEventListener('storage', other);
  };
}
