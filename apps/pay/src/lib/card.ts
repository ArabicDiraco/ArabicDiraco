import type { Assets } from '@arabicdiraco/card-studio';
import { NAME_MAX, read, write, type CardRecipe } from '@arabicdiraco/card-studio/recipe';
import type { BankCard } from '$lib/bank';

/** The look of a Diraco Pay card, made with the same card maker as on the website (packages/card-studio). */

/** The stickers people can put on their card: the same ones as on the website, from static/stickers. */
export const cardStickers = [
  { name: 'hello', label: 'Hello' },
  { name: 'yalla', label: 'Let’s go' },
  { name: 'shukran', label: 'Thank you' },
  { name: 'tamam', label: 'All good' },
  { name: 'mabrook', label: 'Congratulations' },
  { name: 'like', label: 'Thumbs up' },
  { name: 'meetings', label: 'Coffee pot' },
  { name: 'oud', label: 'Oud' },
  { name: 'discover', label: 'Dhow' },
  { name: 'home', label: 'Wind tower' },
  { name: 'saved', label: 'Date palm' },
  { name: 'science', label: 'Astrolabe' },
  { name: 'radio', label: 'Radio' },
  { name: 'creators', label: 'Reed pen' },
  { name: 'diraco-seal', label: 'The Diraco seal' },
  { name: 'made-with-diraco', label: 'Made with Diraco' },
  { name: 'to-the-moon', label: 'To the moon' },
  { name: 'hodl-habibi', label: 'Hold on, habibi' },
  { name: 'buy-the-dip', label: 'Buy the dip' },
  { name: 'chai-and-charts', label: 'Chai and charts' },
  { name: 'the-souq-is-open', label: 'The souq is open' },
  { name: 'salary-day', label: 'Salary day' },
  { name: 'safe-with-me', label: 'Safe with me' },
  { name: 'good-news', label: 'Good news' }
];

export const cardAssets: Assets = {
  white: '/brand/arabic-diraco-wordmark-white.svg',
  colour: '/brand/arabic-diraco-logo.svg',
  sticker: (name) => `/stickers/${name}.svg`
};

/** A name as the bank prints it: in capitals, at most 26 letters. */
export const printedName = (name: string): string => [...name.trim()].slice(0, NAME_MAX).join('').toUpperCase();

/** What to draw for a design, with the name of the bank on it. Null is the standard white card. */
export function cardLook(design: string | null | undefined, name: string): CardRecipe | null {
  const look = read(design);
  if (!look) return null;
  const known = cardStickers.some((s) => s.name === look.sticker);
  return { ...look, name, sticker: known ? look.sticker : '' };
}

/** A design as the bank keeps it. The name isn't part of it. */
export const designText = (look: CardRecipe): string => write({ ...look, name: '' });

/** The design in a link, or null when it isn't one. */
export function designFrom(text: string | null): string | null {
  const look = cardLook(text, '');
  return look && designText(look);
}

/** The line above the name on the card in the bank. */
export const cardDigits = (card: Pick<BankCard, 'last4' | 'expiry'>): string => `•••• ${card.last4}\u2003${card.expiry}`;
