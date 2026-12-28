import { writable } from 'svelte/store';
import { stickerSrc, type StickerName } from '$lib/stickers';

/** The name and picture of a visitor without an account. They stay in their own browser and are never sent to us. */
export interface DeviceProfile {
  name: string;
  /** One of `faces`, or their own photo as a small data address (see `$lib/profile/photo`). Empty: the drawing everybody starts with. */
  picture: string;
}

const KEY = 'arabicdiraco_profile';
export const NAME_MOST = 40;
/** A photo of 256 by 256 is about 15,000 letters. */
const PICTURE_MOST = 120_000;
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** The drawing everybody starts with. */
export const NOBODY = '/icons/user.svg';

/** Our own drawings that work as a small round picture. */
export const faces = [
  'hello', 'yalla', 'shukran', 'sleepy', 'diraco-seal', 'discover', 'saved', 'home', 'meetings', 'oud', 'to-the-moon', 'science'
] as const satisfies readonly StickerName[];

/** Whether it is one of our drawings. */
export const isFace = (picture: string): boolean => (faces as readonly string[]).includes(picture);

export const deviceProfile = writable<DeviceProfile>({ name: '', picture: '' });

/** What was kept, without anything that isn't a name or a picture: other scripts and older versions can write there too. */
export function readProfile(text: string | null): DeviceProfile {
  try {
    const kept = JSON.parse(text ?? '{}') as Partial<DeviceProfile> | null;
    const name = typeof kept?.name === 'string' ? kept.name.replace(/\s+/g, ' ').trim() : '';
    const picture = typeof kept?.picture === 'string' ? kept.picture : '';
    return {
      name: [...name].slice(0, NAME_MOST).join(''),
      picture: isFace(picture) || (picture.length <= PICTURE_MOST && PHOTO.test(picture)) ? picture : ''
    };
  } catch {
    return { name: '', picture: '' };
  }
}

/** Where the picture is. */
export const pictureSrc = ({ picture }: Pick<DeviceProfile, 'picture'>): string =>
  !picture ? NOBODY : isFace(picture) ? stickerSrc(picture as StickerName) : picture;

export const isPhoto = ({ picture }: Pick<DeviceProfile, 'picture'>): boolean => picture.startsWith('data:');

/** What is kept right now. A page's own `onMount` runs before the layout has filled `deviceProfile`. */
export const profileNow = (): DeviceProfile => {
  try {
    return readProfile(localStorage.getItem(KEY));
  } catch {
    return readProfile(null);
  }
};

/** Changes it, and keeps it for the next visit. False when this browser doesn't let websites keep anything. */
export function keepProfile(profile: DeviceProfile): boolean {
  const clean = readProfile(JSON.stringify(profile));
  deviceProfile.set(clean);
  try {
    if (clean.name || clean.picture) localStorage.setItem(KEY, JSON.stringify(clean));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** Reads what was kept once the page runs, and follows other tabs. Returns how to stop. */
export function followProfile(): () => void {
  deviceProfile.set(profileNow());
  const other = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) deviceProfile.set(profileNow());
  };
  window.addEventListener('storage', other);
  return () => window.removeEventListener('storage', other);
}
