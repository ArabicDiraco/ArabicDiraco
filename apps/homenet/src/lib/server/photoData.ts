/**
 * Photos from a phone can hold the place where they were taken, the camera and the time. This takes a photo apart and
 * keeps only the picture, its colours and which side is up. Null when the file is damaged.
 */

/** The smallest Exif block that says which side is up: one entry, tag 0x0112. */
function upright(turn: number): Buffer {
  const hex = [
    'ffe1 0022', // block and its length
    '4578 6966 0000', // "Exif"
    '4d4d 002a 0000 0008', // big-endian, the entries start at 8
    '0001', // one entry
    `0112 0003 0000 0001 000${turn} 0000`,
    '0000 0000' // no more entries
  ];
  return Buffer.from(hex.join('').replace(/\s/g, ''), 'hex');
}

/** Which side is up (1 to 8), from the Exif block of a JPEG. */
function turnOf(block: Buffer): number {
  if (block.subarray(4, 10).toString('latin1') !== 'Exif\0\0') return 1;
  const tiff = block.subarray(10);
  if (tiff.length < 14) return 1;
  const little = tiff.subarray(0, 2).toString('latin1') === 'II';
  const short = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const start = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (start + 2 > tiff.length) return 1;
  for (let i = 0; i < short(start); i++) {
    const at = start + 2 + i * 12;
    if (at + 12 > tiff.length) return 1;
    if (short(at) === 0x0112) return short(at + 8) >= 1 && short(at + 8) <= 8 ? short(at + 8) : 1;
  }
  return 1;
}

function jpeg(bytes: Buffer): Buffer | null {
  const parts: Buffer[] = [];
  let turn = 1;
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd9) break;
    const end = i + 2 + bytes.readUInt16BE(i + 2);
    if (end > bytes.length) return null;
    const block = bytes.subarray(i, end);
    i = end;
    if (marker === 0xe1) turn = Math.max(turn, turnOf(block));
    // Blocks of programs and cameras are left out, except for the colours (E0, the ICC profile in E2, and EE).
    const extra = marker >= 0xe0 && marker <= 0xef;
    const colours = marker === 0xe0 || marker === 0xee || block.subarray(4, 15).toString('latin1') === 'ICC_PROFILE';
    if (extra ? colours : marker !== 0xfe) parts.push(block);
    if (marker !== 0xda) continue;
    // The picture itself goes on until the next real marker.
    const from = i;
    while (i + 1 < bytes.length && !(bytes[i] === 0xff && bytes[i + 1] !== 0 && !(bytes[i + 1] >= 0xd0 && bytes[i + 1] <= 0xd7))) i++;
    if (i + 1 >= bytes.length) i = bytes.length;
    parts.push(bytes.subarray(from, i));
  }
  if (!parts.length) return null;
  return Buffer.concat([bytes.subarray(0, 2), ...(turn > 1 ? [upright(turn)] : []), ...parts, Buffer.from([0xff, 0xd9])]);
}

const PNG_PARTS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs']);

function png(bytes: Buffer): Buffer | null {
  const parts = [bytes.subarray(0, 8)];
  for (let i = 8; i + 12 <= bytes.length; ) {
    const end = i + 12 + bytes.readUInt32BE(i);
    if (end > bytes.length) return null;
    const kind = bytes.subarray(i + 4, i + 8).toString('latin1');
    if (PNG_PARTS.has(kind)) parts.push(bytes.subarray(i, end));
    if (kind === 'IEND') return Buffer.concat(parts);
    i = end;
  }
  return null;
}

const WEBP_PARTS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function webp(bytes: Buffer): Buffer | null {
  const parts: Buffer[] = [];
  const last = Math.min(bytes.length, 8 + bytes.readUInt32LE(4));
  for (let i = 12; i + 8 <= last; ) {
    const size = bytes.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    if (i + 8 + size > bytes.length) return null;
    const kind = bytes.subarray(i, i + 4).toString('latin1');
    if (WEBP_PARTS.has(kind)) {
      const part = Buffer.from(bytes.subarray(i, Math.min(end, bytes.length)));
      // Bits that say there is Exif or XMP further on.
      if (kind === 'VP8X') part[8] &= ~0x0c;
      parts.push(part);
    }
    i = end;
  }
  if (!parts.length) return null;
  const head = Buffer.from(bytes.subarray(0, 12));
  const body = Buffer.concat(parts);
  head.writeUInt32LE(4 + body.length, 4);
  return Buffer.concat([head, body]);
}

export function onlyThePicture(bytes: Buffer, kind: 'jpg' | 'png' | 'webp'): Buffer | null {
  try {
    return { jpg: jpeg, png, webp }[kind](bytes);
  } catch {
    // Reading past the end of a damaged file.
    return null;
  }
}
