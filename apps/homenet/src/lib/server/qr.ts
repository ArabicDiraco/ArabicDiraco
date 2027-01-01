/** HomeNet's own QR code maker: text as bytes, with error correction level M, up to version 20 (about 660 characters). */

const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MAX_VERSION = 20;

const alignments = (version: number) => {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const last = version * 4 + 10;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
};

/** Bytes that fit in the code, error correction included. */
function capacity(version: number): number {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const count = Math.floor(version / 7) + 2;
    bits -= (25 * count - 10) * count - 55;
    if (version >= 7) bits -= 36;
  }
  return Math.floor(bits / 8);
}

const dataBytes = (version: number) => capacity(version) - EC_PER_BLOCK[version] * BLOCKS[version];

// ---------- Reed-Solomon ----------

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
}
const times = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** The divisor polynomial without its first term, highest power first. */
function divisor(degree: number): number[] {
  const out: number[] = [...Array(degree - 1).fill(0), 1];
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = times(out[j], EXP[i]) ^ (out[j + 1] ?? 0);
  }
  return out;
}

function remainder(data: number[], by: number[]): number[] {
  const out = by.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ out.shift()!;
    out.push(0);
    by.forEach((coefficient, i) => (out[i] ^= times(coefficient, factor)));
  }
  return out;
}

/** The text with its padding and error correction, in the order it is drawn. */
function codewords(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  const room = dataBytes(version) * 8;
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => push(byte, 8));
  push(0, Math.min(4, room - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) push(pad, 8);

  const data = Array.from({ length: room / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((sum, bit) => sum * 2 + bit, 0));
  const blocks = BLOCKS[version];
  const size = Math.floor(data.length / blocks);
  const short = blocks - (data.length % blocks);
  const by = divisor(EC_PER_BLOCK[version]);
  let at = 0;
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(at, (at += size + (i < short ? 0 : 1))));
  const checks = parts.map((part) => remainder(part, by));
  const mix = (lists: number[][]) =>
    Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat();
  return [...mix(parts), ...mix(checks)];
}

// ---------- Drawing ----------

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];

type Grid = boolean[][];

/** How hard a code is to scan: long runs, blocks, patterns like the corners, and too much of one colour. */
function penalty(grid: Grid): number {
  const size = grid.length;
  let total = 0;
  let dark = 0;
  for (const turned of [false, true]) {
    for (let a = 0; a < size; a++) {
      let line = '';
      for (let b = 0; b < size; b++) line += (turned ? grid[b][a] : grid[a][b]) ? '1' : '0';
      for (const run of line.match(/0+|1+/g)!) if (run.length >= 5) total += run.length - 2;
      for (const pattern of ['00001011101', '10111010000']) {
        for (let i = line.indexOf(pattern); i >= 0; i = line.indexOf(pattern, i + 1)) total += 40;
      }
      if (!turned) dark += line.replaceAll('0', '').length;
    }
  }
  for (let y = 1; y < size; y++) {
    for (let x = 1; x < size; x++) {
      if (grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y - 1][x - 1]) total += 3;
    }
  }
  return total + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
}

const made = new Map<string, string[] | null>();

/** The code as rows of 0 and 1, without the white edge around it. Null when the text is too long. */
export function qrRows(text: string): string[] | null {
  let rows = made.get(text);
  if (rows === undefined) {
    if (made.size > 2_000) made.clear();
    made.set(text, (rows = draw(text)));
  }
  return rows;
}

function draw(text: string): string[] | null {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= MAX_VERSION && bytes.length + (version < 10 ? 2 : 3) > dataBytes(version)) version++;
  if (version > MAX_VERSION) return null;

  const size = version * 4 + 17;
  const base: Grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed: Grid = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (grid: Grid, x: number, y: number, dark: boolean) => {
    grid[y][x] = dark;
    fixed[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    set(base, 6, i, i % 2 === 0);
    set(base, i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const [x, y] = [cx + dx, cy + dy];
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(base, x, y, ring !== 2 && ring !== 4);
      }
    }
  }
  const spots = alignments(version);
  spots.forEach((cy, i) =>
    spots.forEach((cx, j) => {
      const last = spots.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(base, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    })
  );
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)];
      const dark = ((bits >>> i) & 1) === 1;
      set(base, a, b, dark);
      set(base, b, a, dark);
    }
  }
  const format = (grid: Grid, mask: number) => {
    // Level M is written as 00, so only the mask is left.
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(grid, 8, i, bit(i));
    set(grid, 8, 7, bit(6));
    set(grid, 8, 8, bit(7));
    set(grid, 7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(grid, 14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(grid, size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(grid, 8, size - 15 + i, bit(i));
    set(grid, 8, size - 8, true);
  };
  format(base, 0);

  const words = codewords(bytes, version);
  const order: [number, number][] = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - i : i;
      for (const x of [right, right - 1]) if (!fixed[y][x]) order.push([x, y]);
    }
  }

  let best: Grid = base;
  let lowest = Infinity;
  MASKS.forEach((mask, number) => {
    const grid = base.map((row) => [...row]);
    order.forEach(([x, y], i) => {
      const dark = i < words.length * 8 && ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
      grid[y][x] = dark !== mask(x, y);
    });
    format(grid, number);
    const score = penalty(grid);
    if (score < lowest) [best, lowest] = [grid, score];
  });
  return best.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''));
}

/** Codes the app asked for before: every visit asks for all of them. */
const small = new Map<string, { size: number; bits: string } | null>();

/** The code in little space, for the phone app: one bit for every square, row by row. */
export function qrBits(text: string): { size: number; bits: string } | null {
  let code = small.get(text);
  if (code === undefined) {
    const rows = qrRows(text);
    const bytes = rows?.join('').match(/.{1,8}/g)?.map((bits) => parseInt(bits.padEnd(8, '0'), 2));
    code = rows && bytes ? { size: rows.length, bits: Buffer.from(bytes).toString('base64') } : null;
    if (small.size >= 5000) small.clear();
    small.set(text, code);
  }
  return code;
}
