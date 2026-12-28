import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST, fromDesign, write } from '@arabicdiraco/card-studio/recipe';
import { cardStickers, keepCard, keptCard, readCard } from '$lib/banking/myCard';
import { stickers } from '$lib/stickers';
import { NAME_MOST, NOBODY, deviceProfile, faces, followProfile, isPhoto, keepProfile, pictureSrc, profileNow, readProfile } from '$lib/stores/deviceProfile';

const KEY = 'arabicdiraco_profile';
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
let kept: Map<string, string>;

beforeEach(() => {
  kept = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
    removeItem: (k: string) => kept.delete(k)
  });
  deviceProfile.set({ name: '', picture: '' });
});

describe('the profile of a visitor without an account', () => {
  it('keeps a name and a drawing', () => {
    expect(keepProfile({ name: ' Omar   Haddad ', picture: 'oud' })).toBe(true);
    expect(profileNow()).toEqual({ name: 'Omar Haddad', picture: 'oud' });
    expect(get(deviceProfile)).toEqual({ name: 'Omar Haddad', picture: 'oud' });
    expect(pictureSrc(get(deviceProfile))).toBe('/stickers/oud.svg');
  });

  it('keeps a photo as it is', () => {
    keepProfile({ name: '', picture: PHOTO });
    expect(isPhoto(profileNow())).toBe(true);
    expect(pictureSrc(profileNow())).toBe(PHOTO);
  });

  it('leaves nothing behind when both are taken away', () => {
    keepProfile({ name: 'Omar', picture: '' });
    keepProfile({ name: ' ', picture: '' });
    expect(kept.size).toBe(0);
    expect(pictureSrc(profileNow())).toBe(NOBODY);
  });

  it('ignores what is not a name or a picture', () => {
    const nobody = { name: '', picture: '' };
    for (const text of [null, 'not json', 'null', '[]', '7', '{"name":3,"picture":{}}']) expect(readProfile(text)).toEqual(nobody);
    for (const picture of [
      'https://example.com/me.jpg',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:text/html;base64,PGI+',
      `${PHOTO}" onerror="x`,
      'not-a-sticker',
      `data:image/jpeg;base64,${'A'.repeat(200_000)}`
    ])
      expect(readProfile(JSON.stringify({ picture })).picture).toBe('');
  });

  it('cuts a long name between letters', () => {
    const { name } = readProfile(JSON.stringify({ name: '🌴'.repeat(60) }));
    expect([...name]).toHaveLength(NAME_MOST);
    expect(name).not.toContain('\uFFFD');
  });

  it('says so when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(keepProfile({ name: 'Omar', picture: '' })).toBe(false);
    expect(get(deviceProfile).name).toBe('Omar');
    expect(profileNow().name).toBe('');
  });

  it('follows another tab', () => {
    const listeners: ((e: { key: string | null }) => void)[] = [];
    vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => listeners.push(f), removeEventListener: () => {} });
    const stop = followProfile();
    kept.set(KEY, JSON.stringify({ name: 'Layla', picture: 'home' }));
    listeners[0]({ key: 'arabicdiraco_saved' });
    expect(get(deviceProfile).name).toBe('');
    listeners[0]({ key: KEY });
    expect(get(deviceProfile).name).toBe('Layla');
    stop();
  });

  it('only offers drawings that exist', () => {
    for (const face of faces) expect(stickers).toHaveProperty(face);
  });
});

describe('the card somebody made', () => {
  it('only offers stickers that exist', () => {
    for (const sticker of cardStickers) expect(stickers).toHaveProperty(sticker);
  });

  it('comes back as it was', () => {
    const card = fromDesign(FIRST, { name: 'Omar Haddad', sticker: cardStickers[0] });
    expect(keptCard()).toBeNull();
    keepCard(card);
    expect(keptCard()).toEqual(card);
  });

  it('is read from a link, without a sticker that we do not have', () => {
    const card = fromDesign(FIRST, { name: 'عمر حداد', sticker: 'someone-elses-logo' });
    expect(readCard(write(card))).toEqual({ ...card, sticker: '' });
    expect(readCard('nonsense')).toBeNull();
    expect(readCard('')).toBeNull();
  });
});
