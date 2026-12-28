import { deviceAccount } from '$lib/invest/deviceStore';
import { keepProfile } from './deviceProfile';
import { deviceSaves } from './deviceSaves';

/** Everything the website keeps in this browser itself starts with this. */
const PREFIX = 'arabicdiraco_';

const keys = () => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX));

/** Volume, playback speed and how books are read. */
export function hasPreferences(): boolean {
  try {
    return keys().some((key) => /^arabicdiraco_(player|reader)_/.test(key));
  } catch {
    return false;
  }
}

/** Deletes all of it: name and picture, saves, watchlist, homes, where someone is in a book or an episode, the card they made, the practice account and the preferences. */
export function forgetDeviceData(): void {
  try {
    for (const key of keys()) localStorage.removeItem(key);
  } catch {
    // This browser keeps nothing for websites.
  }
  keepProfile({ name: '', picture: '' });
  deviceSaves.set([]);
  deviceAccount.set(null);
}
