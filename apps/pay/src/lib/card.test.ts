import { existsSync, readFileSync } from 'node:fs';
import { DESIGNS, fromDesign, write } from '@arabicdiraco/card-studio/recipe';
import { describe, expect, it } from 'vitest';
import { cardAssets, cardDigits, cardLook, cardStickers, designFrom, designText, printedName } from './card';

const file = (path: string) => new URL(`../../static${path}`, import.meta.url);
/** What the bank accepts: BankCardDesigns in backend/src/ArabicDiraco.Application/Banking/BankingModel.cs. */
const bankTakes = (design: string) => design.length <= 100 && /^1\.[0-9]{1,2}\.[0-9a-f]{24}\.[0-9]{1,3}\.[0-9]{1,2}\.[0-9]{1,2}\.[a-z0-9-]{0,40}\.$/.test(design);

describe('the design of a card', () => {
  it('goes to the bank without the name, and comes back the same', () => {
    for (const design of DESIGNS)
      for (const { name: sticker } of cardStickers) {
        const look = { ...fromDesign(design), seed: 999, sticker, name: 'Layla Al Mansoori' };
        const text = designText(look);
        expect(bankTakes(text), text).toBe(true);
        expect(cardLook(text, 'LAYLA AL MANSOORI')).toEqual({ ...look, name: 'LAYLA AL MANSOORI' });
      }
  });

  it('is the standard white card without one, or with one that can’t be read', () => {
    for (const text of [null, undefined, '', 'gulf', '1.0.xyz', '<script>']) expect(cardLook(text, 'OMAR')).toBeNull();
  });

  it('from a link never brings a name or a sticker we don’t have', () => {
    const theirs = write({ ...fromDesign(DESIGNS[1]), name: 'Somebody Else', sticker: 'not-ours' });
    expect(designFrom(theirs)).toBe(designText(fromDesign(DESIGNS[1])));
    expect(designFrom('https://example.com')).toBeNull();
  });
});

describe('what stands on it', () => {
  it('is the name as the bank prints it', () => {
    expect(printedName(' Layla Al Mansoori ')).toBe('LAYLA AL MANSOORI');
    expect(printedName('Abdulrahman bin Khalid Al Nahyan')).toBe('ABDULRAHMAN BIN KHALID AL ');
  });

  it('is the last digits and the date', () => {
    expect(cardDigits({ last4: '0146', expiry: '12/29' })).toMatch(/^•••• 0146\s12\/29$/);
  });
});

describe('the pictures', () => {
  it('are all there, and the same as on the website', () => {
    for (const path of [cardAssets.white, cardAssets.colour, ...cardStickers.map((s) => cardAssets.sticker(s.name))]) {
      expect(existsSync(file(path)), path).toBe(true);
      const website = new URL(`../../../web/static${path}`, import.meta.url);
      if (path !== cardAssets.colour && existsSync(website)) expect(readFileSync(file(path), 'utf8') === readFileSync(website, 'utf8'), path).toBe(true);
    }
  });
});
