/** The colours of the drawn covers: shows, stations, recordings and books. */
export const palettes = [
  { bg: '#dfe7dc', a: '#a9bb9d', b: '#7f9a72', ink: '#5a4a1f' },
  { bg: '#e7dfd3', a: '#d1b48c', b: '#b08d57', ink: '#3d2f14' },
  { bg: '#dbe5f1', a: '#9db8dc', b: '#6295d1', ink: '#121417' },
  { bg: '#e9dcdc', a: '#d4a5a0', b: '#b56b62', ink: '#4a1f1a' },
  { bg: '#d9dee6', a: '#8ea0b8', b: '#4d74a4', ink: '#121417' }
];

/** The same name always gives the same number, so it always gets the same cover. */
export function hash(s: string, from = 0): number {
  let h = from;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Counted from another number, so that recordings next to each other on the shelf mostly get different colours. */
export const recordingTone = (title: string) => hash(title, 1856) % palettes.length;
