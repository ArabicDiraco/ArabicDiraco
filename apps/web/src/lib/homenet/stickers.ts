/** HomeNet's own sticker pack; the drawings are in `assets/stickers`. */
export const STICKERS = [
  'advisor',
  'mortgage',
  'saved',
  'market',
  'lost',
  'signin',
  'locked',
  'broken',
  'offline'
] as const;

export type StickerName = (typeof STICKERS)[number];
