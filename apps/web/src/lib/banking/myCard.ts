import type { Assets } from '@arabicdiraco/card-studio';
import { read, write, type CardRecipe } from '@arabicdiraco/card-studio/recipe';
import { stickerSrc, type StickerName } from '$lib/stickers';

/** The card someone made on /Banking/card. It stays in their own browser. */
const KEY = 'arabicdiraco_card';

/** The stickers that look good on a card. */
export const cardStickers = [
  'hello', 'yalla', 'shukran', 'tamam', 'mabrook', 'like', 'meetings', 'oud', 'discover', 'home', 'saved', 'science',
  'radio', 'creators', 'diraco-seal', 'made-with-diraco', 'to-the-moon', 'hodl-habibi', 'buy-the-dip', 'chai-and-charts',
  'the-souq-is-open', 'salary-day', 'safe-with-me', 'good-news'
] as const satisfies readonly StickerName[];

export const cardAssets: Assets = {
  white: '/brand/arabic-diraco-wordmark-white.svg',
  colour: '/brand/arabic-diraco-logo.svg',
  sticker: (name) => stickerSrc(name as StickerName)
};

/** Reads a card from a link or from what was kept. A sticker we don't have is left out. */
export function readCard(text: string | null): CardRecipe | null {
  const card = read(text);
  if (card && !(cardStickers as readonly string[]).includes(card.sticker)) card.sticker = '';
  return card;
}

export function keptCard(): CardRecipe | null {
  try {
    return readCard(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function keepCard(recipe: CardRecipe): void {
  try {
    localStorage.setItem(KEY, write(recipe));
  } catch {
    // This browser keeps nothing for websites.
  }
}
