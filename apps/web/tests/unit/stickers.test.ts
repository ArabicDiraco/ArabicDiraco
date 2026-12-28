import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messagePreview, stickerIn, stickerMessage, stickerNames } from '$lib/stickers';
import { homeSections, sectionGroups } from '$lib/sections';
import { hasPage } from '../routes';

describe('sticker pack', () => {
  it('has exactly one drawing for every name', () => {
    const files = readdirSync('static/stickers').map((f) => f.replace('.svg', ''));
    expect(files.sort()).toEqual([...stickerNames].sort());
  });

  it('round-trips through a chat message', () => {
    for (const name of stickerNames) expect(stickerIn(stickerMessage(name))).toBe(name);
  });

  it('leaves ordinary text and unknown names alone', () => {
    expect(stickerIn('look: [sticker:hello]')).toBeNull();
    expect(stickerIn('[sticker:nope]')).toBeNull();
    expect(stickerIn('[sticker:constructor]')).toBeNull();
    expect(messagePreview('hi')).toBe('hi');
    expect(messagePreview('[sticker:hello]')).toBe('Sticker: Hello');
  });
});

describe('site sections', () => {
  it('only links to pages that exist', () => {
    for (const s of [...homeSections, ...sectionGroups.flatMap((g) => g.items)]) {
      expect(hasPage(s.href), s.href).toBe(true);
    }
    expect(hasPage('/no-such-page')).toBe(false);
  });
});
