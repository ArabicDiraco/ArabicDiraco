/** Puts files behind each other the way `tar` does, so the program `tar` can take them apart again. */

const BLOCK = 512;
const ZEROS = Buffer.alloc(BLOCK);

export interface TarFile {
  name: string;
  size: number;
  bytes: AsyncIterable<Buffer>;
}

function head(name: string, size: number, at: Date): Buffer {
  const b = Buffer.alloc(BLOCK);
  const put = (text: string, from: number) => b.write(text, from, 'latin1');
  if (!/^[\w./-]{1,99}$/.test(name)) throw new Error(`“${name}” can’t go in a backup.`);
  put(name, 0);
  put('0000600\0', 100);
  put('0000000\0', 108);
  put('0000000\0', 116);
  if (size < 8 ** 11) put(`${size.toString(8).padStart(11, '0')}\0`, 124);
  // Over 8 GB it doesn't fit in the old way of writing. GNU tar and others read this.
  else { b[124] = 0x80; b.writeBigUInt64BE(BigInt(size), 128); }
  put(`${Math.floor(at.getTime() / 1000).toString(8).padStart(11, '0')}\0`, 136);
  put('        ', 148);
  put('0', 156);
  put('ustar\x0000', 257);
  put(`${b.reduce((sum, v) => sum + v, 0).toString(8).padStart(6, '0')}\0 `, 148);
  return b;
}
const fill = (size: number): Buffer => ZEROS.subarray(0, (BLOCK - (size % BLOCK)) % BLOCK);

export async function* tar(files: Iterable<TarFile>, at = new Date()): AsyncGenerator<Buffer> {
  for (const f of files) {
    yield head(f.name, f.size, at);
    let n = 0;
    for await (const part of f.bytes) {
      n += part.length;
      yield part;
    }
    if (n !== f.size) throw new Error(`${f.name} changed while it was copied.`);
    yield fill(f.size);
  }
  yield Buffer.alloc(2 * BLOCK);
}

/** One file after the other. Whoever asks for the next one has to be done with the one before. */
export async function* untar(from: AsyncIterable<Buffer>): AsyncGenerator<TarFile> {
  const source = from[Symbol.asyncIterator]();
  let have: Buffer = Buffer.alloc(0);
  const take = async (most: number): Promise<Buffer> => {
    while (!have.length) {
      const { done, value } = await source.next();
      if (done) throw new Error('This backup was cut short.');
      have = value;
    }
    const got = have.subarray(0, most);
    have = have.subarray(got.length);
    return got;
  };
  const exactly = async (size: number): Promise<Buffer> => {
    const parts: Buffer[] = [];
    for (let left = size; left > 0; ) {
      const part = await take(left);
      parts.push(part);
      left -= part.length;
    }
    return Buffer.concat(parts);
  };
  for (;;) {
    const h = await exactly(BLOCK);
    if (h.equals(ZEROS)) break;
    const name = h.toString('latin1', 0, h.indexOf(0));
    const size = h[124] & 0x80 ? Number(h.readBigUInt64BE(128)) : parseInt(h.toString('latin1', 124, 135), 8);
    if (!/^[\w./-]{1,99}$/.test(name) || name.split('/').includes('..') || name.startsWith('/') || !(size >= 0)) throw new Error('Something in this backup isn’t from Telebey.');
    let left = size;
    async function* bytes() {
      while (left > 0) {
        const part = await take(left);
        left -= part.length;
        yield part;
      }
    }
    yield { name, size, bytes: bytes() };
    while (left > 0) left -= (await take(left)).length;
    await exactly(fill(size).length);
  }
  // The rest belongs to it too: reading on checks that nothing was cut off.
  while (!(await source.next()).done);
}
