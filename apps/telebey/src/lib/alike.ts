/** To see that two things are the same however they are written: no capitals, spaces, signs or Arabic digits. */
export const alike = (text: string): string =>
  text.normalize('NFKC').toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[^\p{L}\p{N}]+/gu, '');
