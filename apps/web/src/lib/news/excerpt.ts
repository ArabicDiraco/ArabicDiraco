/**
 * The most the website shows of a story that another publisher wrote: enough to know what it is about. The story itself
 * belongs to them, so it is read on their website.
 */
export const EXCERPT_LENGTH = 480;

/** The beginning of a text, up to the end of a sentence when there is one, with its paragraphs. */
export function excerpt(text: string | null | undefined, most = EXCERPT_LENGTH): string {
  const clean = (text ?? '').trim();
  if (clean.length <= most) return clean;
  const start = clean.slice(0, most);
  const sentence = Math.max(...['. ', '.\n', '! ', '? ', '.” ', '." '].map((end) => start.lastIndexOf(end) + (start.includes(end) ? end.trimEnd().length : 0)));
  if (sentence > most * 0.5) return start.slice(0, sentence);
  return `${start.slice(0, most - 1).replace(/\s+\S*$/, '')}…`;
}
