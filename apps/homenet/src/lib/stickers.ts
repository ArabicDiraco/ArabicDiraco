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
  'offline',
  'sent'
] as const;

export type StickerName = (typeof STICKERS)[number];
