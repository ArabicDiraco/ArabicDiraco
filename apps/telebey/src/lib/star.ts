/** The outline of the price star, around 0,0 with a radius of 118. */
export const STAR = 'M' + Array.from({ length: 32 }, (_, i) => {
  const r = i % 2 ? 104 : 118, a = (Math.PI * i) / 16;
  return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`;
}).join('L') + 'Z';

/** Long words get smaller letters. */
export const fits = (text: string, size: number, room: number) => Math.min(size, Math.round(room / text.length));
