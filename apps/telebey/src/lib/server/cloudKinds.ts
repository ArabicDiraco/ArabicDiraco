/** Which files Telebey Cloud takes, and how a file is handed out without it ever being able to do anything. */

export type CloudFileType = 'image' | 'video' | 'audio' | 'document' | 'archive' | 'code' | 'other';

const PLAIN = 'application/octet-stream';
const list = (type: CloudFileType, mimes: Record<string, string>): [string, { type: CloudFileType; mime: string }][] =>
  Object.entries(mimes).map(([ext, mime]) => [ext, { type, mime }]);

/** What people keep: photos, video, sound, documents and archives. Web pages, programs and scripts are not on it. */
const KINDS = new Map([
  ...list('image', {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
    heic: 'image/heic', heif: 'image/heic', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', dng: PLAIN
  }),
  ...list('video', {
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/x-matroska', avi: 'video/x-msvideo'
  }),
  ...list('audio', { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', amr: 'audio/amr' }),
  ...list('document', {
    pdf: 'application/pdf', txt: 'text/plain', md: 'text/plain', csv: 'text/plain', log: 'text/plain', json: 'text/plain', jsonl: 'text/plain', yaml: 'text/plain', yml: 'text/plain', rtf: 'application/rtf',
    parquet: PLAIN, onnx: PLAIN, gguf: PLAIN, safetensors: PLAIN, pt: PLAIN,
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation',
    pages: PLAIN, numbers: PLAIN, key: PLAIN, epub: 'application/epub+zip', ics: 'text/calendar', vcf: 'text/vcard'
  }),
  ...list('archive', {
    zip: 'application/zip', '7z': 'application/x-7z-compressed', rar: 'application/vnd.rar', tar: 'application/x-tar', gz: 'application/gzip',
    tgz: 'application/gzip', bz2: 'application/x-bzip2', xz: 'application/x-xz'
  })
]);
const CODE = new Set('js mjs ts jsx tsx svelte vue html htm css scss xml yaml yml py rb go rs cs java swift kt sql c cpp h toml ini'.split(' '));

export const DEFAULT_ALLOWED = [...KINDS.keys()];
export const DEFAULT_BLOCKED = 'exe bat cmd com msi dll scr vbs ps1 sh jar app apk lnk iso dmg php phtml phar html htm xhtml mhtml svg js mjs hta wsf swf'.split(' ');

/** Browsers show these without running anything in them. Everything else is only ever saved. */
const SHOWN = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/bmp',
  'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp',
  'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/ogg', 'audio/flac',
  'application/pdf', 'text/plain'
]);
export const canShow = (mime: string): boolean => SHOWN.has(mime);

export const extOf = (name: string): string => /\.([a-z0-9]{1,12})$/i.exec(name)?.[1].toLowerCase() ?? '';

/** Some phones hand over a photo without the end of its name. */
export function withExt(name: string, mime: string): string {
  if (extOf(name)) return name;
  const found = [...KINDS].find(([, k]) => k.mime === mime.split(';')[0].trim().toLowerCase() && k.mime !== PLAIN && k.mime !== 'text/plain');
  return found ? `${name}.${found[0]}` : name;
}

export function cleanName(raw: string, fallback = 'Untitled'): string {
  const name = raw
    .normalize('NFC')
    // Signs you can't see can make "exe.jpg" look like another name.
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  const ext = extOf(name);
  const short = name.length <= 180 ? name : ext ? `${name.slice(0, 179 - ext.length).trimEnd()}.${ext}` : name.slice(0, 180).trimEnd();
  return short || fallback;
}

const has = (head: Buffer, hex: string, at = 0) => head.subarray(at, at + hex.length / 2).toString('hex') === hex;
const word = (head: Buffer, at: number, n: number) => head.subarray(at, at + n).toString('latin1');

/** Programs, scripts and web pages, whatever they are called. */
function isDangerous(head: Buffer): boolean {
  if (word(head, 0, 2) === 'MZ' && head.subarray(0, 128).includes(0)) return true; // Windows
  if (['7f454c46', 'feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe', '4c00000001140200'].some((x) => has(head, x))) return true; // Linux, macOS, Java, shortcuts
  const text = head.toString('latin1').replace(/^(?:\xef\xbb\xbf|\xff\xfe|\xfe\xff)/, '').replace(/\0/g, '').trimStart().toLowerCase();
  return /^#!\s*\//.test(text) || /^<(?:!doctype\s+(?:html|svg)|html|head|body|script|iframe|svg|\?php|%@)/.test(text) || (/^<(?:\?xml|!--)/.test(text) && /<(?:html|svg|script)[\s>]/.test(text));
}

/** What the first bytes say it is, for the kinds a browser may show. */
function trueMime(head: Buffer): string | null {
  if (has(head, '89504e47')) return 'image/png';
  if (has(head, 'ffd8ff')) return 'image/jpeg';
  if (word(head, 0, 4) === 'GIF8') return 'image/gif';
  if (word(head, 0, 2) === 'BM') return 'image/bmp';
  if (word(head, 0, 4) === 'RIFF') return { WEBP: 'image/webp', WAVE: 'audio/wav' }[word(head, 8, 4)] ?? null;
  if (word(head, 4, 4) === 'ftyp') {
    const brand = word(head, 8, 4);
    if (/^avi[fs]/.test(brand)) return 'image/avif';
    if (/^(?:hei|hev|mif1|msf1)/.test(brand)) return 'image/heic';
    if (brand === 'qt  ') return 'video/quicktime';
    if (/^3g/.test(brand)) return 'video/3gpp';
    return /^M4[AB]/.test(brand) ? 'audio/mp4' : 'video/mp4';
  }
  if (['moov', 'mdat', 'wide', 'free'].includes(word(head, 4, 4))) return 'video/quicktime';
  if (has(head, '1a45dfa3')) return head.includes('webm') ? 'video/webm' : 'video/x-matroska';
  if (word(head, 0, 4) === 'OggS') return 'audio/ogg';
  if (word(head, 0, 4) === 'fLaC') return 'audio/flac';
  if (word(head, 0, 3) === 'ID3') return 'audio/mpeg';
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return (head[1] & 0xf6) === 0xf0 ? 'audio/aac' : 'audio/mpeg';
  return head.subarray(0, 1024).includes('%PDF-') ? 'application/pdf' : null;
}

export const DANGEROUS = 'This is a program or a web page. Those can harm people, so we don’t keep them.';

export function kindOf(ext: string): CloudFileType {
  return KINDS.get(ext)?.type ?? (CODE.has(ext) ? 'code' : 'other');
}

/** Looks at the start of a file and settles what it is. What the sender says it is doesn't count. */
export function settle(name: string, head: Buffer): { mime: string; type: CloudFileType } {
  if (isDangerous(head)) throw new Error(DANGEROUS);
  const kind = KINDS.get(extOf(name));
  if (!kind) return { mime: PLAIN, type: kindOf(extOf(name)) };
  const { type, mime } = kind;
  if (type === 'image' || type === 'video' || type === 'audio') {
    const found = trueMime(head);
    return { type, mime: found && /^(?:image|video|audio)\//.test(found) ? found : PLAIN };
  }
  if (mime === 'application/pdf') return { type, mime: trueMime(head) === mime ? mime : PLAIN };
  if (mime === 'text/plain') return { type, mime: head.includes(0) ? PLAIN : mime };
  return { type, mime };
}

/** The way out for every file: nothing in it runs, no other website can use it, and the browser asks again each time. */
export function fileHeaders(name: string, mime: string, save: boolean, etag = ''): Record<string, string> {
  const show = !save && canShow(mime);
  const pdf = mime === 'application/pdf';
  return {
    'content-type': show ? (mime === 'text/plain' ? 'text/plain; charset=utf-8' : mime) : PLAIN,
    'content-disposition': disposition(name, show),
    'x-content-type-options': 'nosniff',
    // Chrome shows no PDF at all in a sandbox. A PDF can't reach the page around it.
    'content-security-policy': `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'${show && pdf ? '' : '; sandbox'}`,
    'cross-origin-resource-policy': 'same-origin',
    'referrer-policy': 'no-referrer',
    'cache-control': 'private, no-cache',
    ...(etag ? { etag } : {})
  };
}

/** The name goes along twice: in plain letters for old programs, and as it is, also in Arabic. */
export function disposition(name: string, show = false): string {
  const ascii = name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\%]/g, '_').trim();
  const plain = !ascii || ascii.startsWith('.') ? `file${ascii}` : ascii;
  const full = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${show ? 'inline' : 'attachment'}; filename="${plain}"; filename*=UTF-8''${full}`;
}
