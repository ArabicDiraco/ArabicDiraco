/**
 * The key that opens the backups. It is made here, in the browser of the owner, and saved as a file. Only its public part goes to the
 * server, so the server can lock backups but never open them. It is a key of the program `age`, which can open them too.
 */

const ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
/** The start of an X25519 secret key in the form that browsers take. */
const FRONT = [0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x6e, 4, 0x22, 4, 0x20];

function checksum(values: number[]): number {
  let sum = 1;
  for (const v of values) {
    const top = sum >>> 25;
    sum = ((sum & 0x1ffffff) << 5) ^ v;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((top >>> i) & 1) sum ^= g; });
  }
  return sum;
}
const spread = (prefix: string): number[] => [...[...prefix].map((c) => c.charCodeAt(0) >> 5), 0, ...[...prefix].map((c) => c.charCodeAt(0) & 31)];
/** Bits in groups of another size: bytes to letters, or back. */
function regroup(data: Iterable<number>, from: number, to: number): number[] {
  const out: number[] = [];
  let have = 0;
  let bits = 0;
  for (const v of data) {
    have = ((have << from) | v) & 0xfff;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((have >>> bits) & ((1 << to) - 1));
    }
  }
  if (from > to && bits) out.push((have << (to - bits)) & ((1 << to) - 1));
  return out;
}
function write(prefix: string, key: Uint8Array): string {
  const words = regroup(key, 8, 5);
  const sum = checksum([...spread(prefix), ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  return `${prefix}1${[...words, ...[5, 4, 3, 2, 1, 0].map((i) => (sum >>> (5 * i)) & 31)].map((w) => ALPHABET[w]).join('')}`;
}
function read(prefix: string, text: string): Uint8Array<ArrayBuffer> | null {
  const small = text.trim().toLowerCase();
  if (!small.startsWith(`${prefix}1`)) return null;
  const words = [...small.slice(prefix.length + 1)].map((c) => ALPHABET.indexOf(c));
  if (words.includes(-1) || checksum([...spread(prefix), ...words]) !== 1) return null;
  const key = regroup(words.slice(0, -6), 5, 8);
  return key.length === 32 ? new Uint8Array(key) : null;
}

const SECRET = 'age-secret-key-';
const recipient = async (key: CryptoKey): Promise<string> => write('age', new Uint8Array(await crypto.subtle.exportKey('raw', key)));

export interface BackupKey {
  /** What the server gets. */
  recipient: string;
  /** What only the owner has. */
  file: string;
}
export async function makeBackupKey(signedBy: string): Promise<BackupKey> {
  const pair = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']).catch(() => null) as CryptoKeyPair | null;
  if (!pair) throw new Error('This browser is too old to make a key. Use the newest Chrome, Edge, Firefox or Safari.');
  const to = await recipient(pair.publicKey);
  const secret = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).slice(-32);
  const file = [
    `# The key of the backups of Telebey, made on ${new Date().toISOString().slice(0, 10)}.`,
    '# Without it nobody can open a backup, not even you. Keep it in two places, and not on the server.',
    '# Whoever has it can read every backup.',
    `# Public key: ${to}`,
    `# Signed by: ${signedBy}`,
    write(SECRET, secret).toUpperCase(),
    '',
  ].join('\n');
  return { recipient: to, file };
}

/** The public parts of the keys in a file. The file itself stays in the browser. */
export async function recipientsIn(file: string): Promise<string[]> {
  const found: string[] = [];
  for (const line of file.split(/\r?\n/)) {
    const secret = read(SECRET, line);
    if (!secret) continue;
    const key = await crypto.subtle.importKey('pkcs8', new Uint8Array([...FRONT, ...secret]), { name: 'X25519' }, true, ['deriveBits']);
    // This is the only form in which a browser tells the public part of a secret key.
    const { x } = await crypto.subtle.exportKey('jwk', key);
    found.push(write('age', Uint8Array.from(atob(x!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  }
  return found;
}
