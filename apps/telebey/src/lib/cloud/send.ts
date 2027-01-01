import { get, writable, type Readable } from 'svelte/store';
import { tx } from '$lib/i18n';
import { smallPicture } from './picture';

/**
 * Sends files in pieces of 1 MB. When the connection drops it waits, asks the server how far it got and goes on from there,
 * so a lift, a tunnel or a phone that goes to sleep never costs a whole film.
 */

export interface Going {
  id: number;
  name: string;
  size: number;
  sent: number;
  /** stuck: no connection right now, it goes on by itself. */
  state: 'waiting' | 'sending' | 'stuck' | 'done' | 'failed' | 'stopped';
  /** An English sentence, to show with $t(). */
  error: string;
  /** Address of a small picture. */
  picture: string;
  folderHash: string;
}

export interface Sender {
  list: Readable<Going[]>;
  add(files: File[], folderHash?: string): void;
  stop(id: number): void;
  again(id: number): void;
  /** Takes everything that is finished off the list. */
  clear(): void;
}

interface Options {
  /** How the server knows who sends this, when it isn't somebody who is signed in. */
  headers?: Record<string, string>;
  /** The name of the phone or person, for the owner to see. */
  from?: () => string;
  onDone?: (file: Going) => void;
}

const API = '/api/telebey/cloud/uploads';
const PIECE = 1024 * 1024;
/** On a bad connection smaller pieces get through where a big one never does. */
const SMALLEST = 64 * 1024;
/** So many tries without getting any further, with longer and longer waits, and it says so. */
const TRIES = 14;
const AT_ONCE = 2;
/** Without a sign of life for this long, the connection is gone, whatever the browser thinks. */
const SILENT = 40_000;

const BROKEN = tx('We can’t read this file any more. Choose it again.');
const WRONG = tx('Something went wrong. Try again.');

/** The server said no. Trying again won't change that. */
class Refused extends Error {}
/** The server doesn't know this upload any more. */
class Lost extends Error {}

interface Answer { status: number; body: Record<string, unknown>; offset: number | null; wait: number }

function ask(method: string, url: string, headers: Record<string, string>, body: XMLHttpRequestBodyInit | null, signal: AbortSignal, onProgress?: (sent: number) => void): Promise<Answer> {
  return new Promise((done, fail) => {
    const xhr = new XMLHttpRequest();
    let quiet = setTimeout(() => xhr.abort(), SILENT);
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => xhr.abort(), SILENT); };
    const stop = () => xhr.abort();
    const end = () => { clearTimeout(quiet); signal.removeEventListener('abort', stop); };
    xhr.open(method, url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => { alive(); onProgress?.(e.loaded); };
    xhr.upload.onload = alive;
    xhr.onload = () => {
      end();
      let parsed: Record<string, unknown> = {};
      try { parsed = JSON.parse(xhr.responseText || '{}'); } catch { /* not ours */ }
      const offset = xhr.getResponseHeader('upload-offset');
      done({ status: xhr.status, body: parsed, offset: offset === null ? null : Number(offset), wait: Number(xhr.getResponseHeader('retry-after') ?? 0) * 1000 });
    };
    xhr.onerror = xhr.onabort = () => { end(); fail(new Error('offline')); };
    if (signal.aborted) return void (end(), fail(new Error('stopped')));
    signal.addEventListener('abort', stop);
    xhr.send(body);
  });
}

/** Waits, but not longer than it takes for the connection to come back. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((done) => {
    const go = () => {
      clearTimeout(timer);
      removeEventListener('online', go);
      signal.removeEventListener('abort', go);
      done();
    };
    const timer = setTimeout(go, ms);
    addEventListener('online', go);
    signal.addEventListener('abort', go);
  });
}

/** iPhones call every photo from the camera image.jpg. A time says more, and keeps them apart. */
function nameOf(file: File): string {
  const m = /^(image|photo|video|capturedvideo|trim|recording)\.(\w+)$/i.exec(file.name);
  if (!m) return file.name;
  const at = new Date(file.lastModified || Date.now());
  const two = (n: number) => String(n).padStart(2, '0');
  const what = file.type.startsWith('video') || /mov|mp4/i.test(m[2]) ? 'Video' : file.type.startsWith('audio') ? 'Recording' : 'Photo';
  return `${what} ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}.${two(at.getMinutes())}.${two(at.getSeconds())}.${m[2].toLowerCase()}`;
}

const kindOf = (file: File): 'image' | 'video' | null =>
  /^image\//.test(file.type) || /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp)$/i.test(file.name) ? 'image' : /^video\//.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name) ? 'video' : null;

export function makeSender(options: Options = {}): Sender {
  const list = writable<Going[]>([]);
  const files = new Map<number, File>();
  const stops = new Map<number, AbortController>();
  let nextId = 1;
  let busy = 0;

  const set = (id: number, change: Partial<Going>) => list.update((all) => all.map((g) => (g.id === id ? { ...g, ...change } : g)));
  const find = (id: number) => get(list).find((g) => g.id === id);

  async function send(id: number): Promise<void> {
    const file = files.get(id)!;
    const going = find(id)!;
    const stop = new AbortController();
    stops.set(id, stop);
    set(id, { state: 'sending', error: '', sent: 0 });

    // The list shows what it is while it goes. The same picture goes along for the lists afterwards.
    const kind = kindOf(file);
    const picture = kind ? smallPicture(file, kind) : Promise.resolve(null);
    if (!going.picture) void picture.then((blob) => { if (blob && find(id)) set(id, { picture: URL.createObjectURL(blob) }); });

    let failed = 0;
    /** Asks again until there is an answer. Only the server or the visitor can end it. */
    const keepAsking = async (method: string, path: string, headers: Record<string, string>, body: () => Promise<XMLHttpRequestBodyInit | null>, onProgress?: (sent: number) => void, once = false): Promise<Answer> => {
      for (;;) {
        const data = await body().catch(() => { throw new Refused(BROKEN); });
        const answer = await ask(method, `${API}${path}`, { ...options.headers, ...headers }, data, stop.signal, onProgress).catch(() => null);
        if (stop.signal.aborted) throw new Refused('');
        if (answer && answer.status < 500 && ![0, 408, 425, 429].includes(answer.status)) {
          if (failed) { failed = 0; set(id, { state: 'sending' }); }
          return answer;
        }
        if (++failed >= 2 || !navigator.onLine) set(id, { state: 'stuck' });
        await pause(answer?.wait || Math.min(15_000, 700 * 2 ** Math.min(failed, 6)), stop.signal);
        if (once) return { status: 0, body: {}, offset: null, wait: 0 };
      }
    };
    const nothing = async () => null;
    const refused = (a: Answer) => new Refused(typeof a.body.error === 'string' ? a.body.error : WRONG);

    const whole = async (): Promise<void> => {
      const init = await keepAsking('POST', '/init', { 'content-type': 'application/json' }, async () =>
        JSON.stringify({ fileName: going.name, totalBytes: file.size, mime: file.type, folderHash: going.folderHash, actorName: options.from?.() ?? '', lastModified: file.lastModified }));
      if (init.status !== 201) throw refused(init);
      const upload = `/${String(init.body.uploadId)}`;
      let at = 0;
      let step = PIECE;
      let dry = 0;
      try {
        while (at < file.size) {
          const from = at;
          const piece = await keepAsking('PATCH', upload, { 'content-type': 'application/offset+octet-stream', 'upload-offset': String(from) },
            // Read now, so a file that is gone says so here and not as a lost connection.
            async () => new Blob([await file.slice(from, from + step).arrayBuffer()]),
            (sent) => set(id, { sent: Math.min(file.size, from + sent) }), true);
          if (piece.status === 404) throw new Lost();
          if (piece.status === 200 && piece.offset !== null) {
            at = piece.offset;
            step = Math.min(PIECE, step * 2);
          } else if (piece.status === 0 || piece.status === 409) {
            // It may have arrived although we never heard so.
            const now = await keepAsking('HEAD', upload, {}, nothing);
            if (now.status !== 200 || now.offset === null) throw new Lost();
            at = now.offset;
            step = Math.max(SMALLEST, step / 4);
          } else throw refused(piece);
          set(id, { sent: at });
          if (at > from) dry = 0;
          else if (++dry > TRIES) throw new Refused(WRONG);
          else if (dry > 2) await pause(Math.min(15_000, 400 * 2 ** dry), stop.signal);
        }
        const small = await picture;
        const done = await keepAsking('POST', `${upload}/complete`, small ? { 'content-type': 'image/jpeg' } : {}, async () => small);
        if (done.status === 404) throw new Lost();
        if (done.status !== 201) throw refused(done);
      } catch (err) {
        if (stop.signal.aborted) void fetch(`${API}${upload}`, { method: 'DELETE', headers: options.headers, keepalive: true }).catch(() => {});
        throw err;
      }
    };

    try {
      for (let again = 0; ; again++) {
        try { await whole(); break; } catch (err) {
          if (!(err instanceof Lost) || again >= 2) throw err;
          set(id, { sent: 0 });
        }
      }
      set(id, { state: 'done', sent: file.size });
      files.delete(id);
      const finished = find(id);
      if (finished) options.onDone?.(finished);
    } catch (err) {
      if (stop.signal.aborted) set(id, { state: 'stopped' });
      else set(id, { state: 'failed', error: err instanceof Refused ? err.message : WRONG });
    } finally {
      stops.delete(id);
    }
  }

  function start(): void {
    while (busy < AT_ONCE) {
      const next = get(list).find((g) => g.state === 'waiting');
      if (!next) return;
      busy++;
      set(next.id, { state: 'sending' });
      void send(next.id).finally(() => { busy--; start(); });
    }
  }

  return {
    list,
    add(added, folderHash = '0') {
      const fresh = added.map((file): Going => {
        const id = nextId++;
        files.set(id, file);
        return { id, name: nameOf(file), size: file.size, sent: 0, state: 'waiting', error: '', picture: '', folderHash };
      });
      list.update((all) => [...all, ...fresh]);
      start();
    },
    stop(id) {
      if (find(id)?.state === 'waiting') set(id, { state: 'stopped' });
      stops.get(id)?.abort();
    },
    again(id) {
      if (!files.has(id) || stops.has(id)) return;
      set(id, { state: 'waiting', error: '', sent: 0 });
      start();
    },
    clear() {
      const over = (g: Going) => ['done', 'failed', 'stopped'].includes(g.state);
      for (const g of get(list).filter(over)) {
        if (g.picture) URL.revokeObjectURL(g.picture);
        files.delete(g.id);
      }
      list.update((all) => all.filter((g) => !over(g)));
    }
  };
}

/** For a bar across all of them. */
export function progress(list: Going[]): { left: number; done: number; failed: number; part: number; stuck: boolean } {
  const counted = list.filter((g) => g.state !== 'stopped' && g.state !== 'failed');
  const total = counted.reduce((n, g) => n + g.size, 0);
  return {
    left: list.filter((g) => ['waiting', 'sending', 'stuck'].includes(g.state)).length,
    done: list.filter((g) => g.state === 'done').length,
    failed: list.filter((g) => g.state === 'failed').length,
    part: total ? counted.reduce((n, g) => n + (g.state === 'done' ? g.size : g.sent), 0) / total : 1,
    stuck: list.some((g) => g.state === 'stuck')
  };
}

// ─── Whole folders ──────────────────────────────────────────────────────────

export interface Placed { file: File; path: string[] }

/** What somebody dropped on the page, with the folders it was in. */
export async function dropped(data: DataTransfer): Promise<Placed[]> {
  const entries = [...data.items].map((item) => item.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...data.files].map((file) => ({ file, path: [] }));
  const found: Placed[] = [];
  const walk = async (entry: FileSystemEntry, path: string[]): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File | null>((done) => (entry as FileSystemFileEntry).file(done, () => done(null)));
      if (file) found.push({ file, path });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const some = await new Promise<FileSystemEntry[]>((done) => reader.readEntries(done, () => done([])));
      if (!some.length) return;
      for (const e of some) await walk(e, [...path, entry.name]);
    }
  };
  for (const e of entries) await walk(e, []);
  return found;
}

/** From a button that picks a folder. */
export const picked = (files: FileList): Placed[] => [...files].map((file) => ({ file, path: file.webkitRelativePath.split('/').slice(0, -1) }));

/** Files that computers put in every folder and nobody wants to keep. */
export const isJunk = (file: File): boolean => /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$/i.test(file.name);
