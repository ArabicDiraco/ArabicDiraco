import { STICKERS, type Sticker } from '$lib/data/stickers';

const byId = new Map(STICKERS.map((s) => [s.id, s]));

export const stickerCode = (id: string) => `:${id}:`;

export type MessagePart = { sticker: Sticker; text?: undefined } | { text: string; sticker?: undefined };

/** Splits a message into plain text and stickers. Codes that aren't in the pack stay as text. */
export function splitStickers(message: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let text = '';
  const flush = () => {
    if (text.trim()) parts.push({ text: text.trim() });
    text = '';
  };
  let last = 0;
  for (const m of message.matchAll(/:([a-z][a-z-]*):/g)) {
    const sticker = byId.get(m[1]);
    if (!sticker) continue;
    text += message.slice(last, m.index);
    flush();
    parts.push({ sticker });
    last = m.index + m[0].length;
  }
  text += message.slice(last);
  flush();
  return parts;
}
