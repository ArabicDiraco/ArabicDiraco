/** The text of an article in parts: a line that starts with "# " is a heading, the rest is shown as it was written. */
export function articleParts(text: string): { heading: boolean; text: string }[] {
  return text
    .split(/^(# .+)$/m)
    .map((part) => ({ heading: part.startsWith('# '), text: part.replace(/^# /, '').trim() }))
    .filter((part) => part.text);
}
