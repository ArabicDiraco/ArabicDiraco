/**
 * Words that a customer typed, for in an email to somebody else. Mail programs turn everything that looks like an address into a
 * link. Without the dots and slashes it doesn't.
 */
export const plain = (text: string, max: number): string =>
  text
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069]+/g, ' ')
    .replace(/\S*:\/\/\S*|\bwww\.\S*/gi, '')
    .replace(/[./\\@](?=\S)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** One line of text, as it was typed. */
export const oneLine = (text: unknown, max: number): string =>
  String(text ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2060-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
