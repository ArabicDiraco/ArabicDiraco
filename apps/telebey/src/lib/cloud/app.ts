import { getContext, setContext } from 'svelte';
import { writable, type Writable } from 'svelte/store';

/**
 * Whether Cloud was opened from its own icon on somebody's home screen. Then it fills the screen like an app, without the header of the site.
 * Kept per page and not in the module, because the server renders pages of many people at once.
 */
const KEY = Symbol('cloud app');
export const provideCloudApp = (first: boolean): Writable<boolean> => setContext(KEY, writable(first));
export const cloudApp = (): Writable<boolean> => getContext(KEY);

const NOTE = 'tb_cloud_app';
/** Runs in the browser: the address says so only the first time, so it is written down for this window. */
export function isCloudApp(first: boolean): boolean {
  if (!matchMedia('(display-mode: standalone)').matches) return false;
  if (first) sessionStorage.setItem(NOTE, '1');
  return sessionStorage.getItem(NOTE) === '1';
}

/** Chrome on Android can put Cloud on the home screen itself, once it says so. */
interface InstallEvent extends Event { prompt(): Promise<void> }
export const installer = writable<InstallEvent | null>(null);
export function waitForInstaller(): () => void {
  const ready = (e: Event) => { e.preventDefault(); installer.set(e as InstallEvent); };
  addEventListener('beforeinstallprompt', ready);
  return () => removeEventListener('beforeinstallprompt', ready);
}
