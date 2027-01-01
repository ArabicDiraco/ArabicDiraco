/**
 * In-memory per-user Server-Sent Events (SSE) hub for Telebey Cloud.
 * Lets desktop Telebey Cloud refresh instantaneously when a phone uploads a photo
 * wirelessly via QR code, when a File Request submission arrives, or when a file is shared.
 */

export interface CloudLiveEvent {
  type:
    | 'file.uploaded'
    | 'file.version'
    | 'wireless.uploaded'
    | 'request.submitted'
    | 'folder.created'
    | 'workspace.changed';
  folderHash?: string;
  fileHash?: string;
  fileName?: string;
  actor?: string;
  at: string;
}

type Listener = (event: CloudLiveEvent) => void;

const listeners = new Map<string, Set<Listener>>();

export function subscribeCloudEvents(userId: string, fn: Listener): () => void {
  const set = listeners.get(userId) ?? new Set();
  listeners.set(userId, set.add(fn));
  return () => {
    set.delete(fn);
    if (!set.size && listeners.get(userId) === set) listeners.delete(userId);
  };
}

export function emitCloudEvent(userId: string, event: Omit<CloudLiveEvent, 'at'>): void {
  const full: CloudLiveEvent = { ...event, at: new Date().toISOString() };
  for (const fn of [...(listeners.get(userId) ?? [])]) {
    try { fn(full); } catch { /* that page is closed */ }
  }
}

const PING = 25_000;
/** The page connects again by itself, and then we look again at who is asking. */
const LONGEST = 15 * 60_000;
const MOST = 8;
const streams = new Map<string, (() => void)[]>();

/** When somebody signs out somewhere. The pages that are still signed in connect again by themselves. */
export const closeCloudStreams = (userId: string): void => [...(streams.get(userId) ?? [])].forEach((stop) => stop());

/** One open page. With too many of them the oldest closes. */
export function cloudEventStream(userId: string): Response {
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(out) {
      const send = (text: string) => { try { out.enqueue(encoder.encode(text)); } catch { stop(); } };
      const leave = subscribeCloudEvents(userId, (event) => send(`event: cloud\ndata: ${JSON.stringify(event)}\n\n`));
      const ping = setInterval(() => send(': ping\n\n'), PING);
      const end = setTimeout(() => stop(), LONGEST);
      stop = () => {
        stop = () => {};
        leave();
        clearInterval(ping);
        clearTimeout(end);
        const left = (streams.get(userId) ?? []).filter((x) => x !== mine);
        if (left.length) streams.set(userId, left);
        else streams.delete(userId);
        try { out.close(); } catch { /* the visitor already left */ }
      };
      const mine = () => stop();
      const all = [...(streams.get(userId) ?? []), mine];
      streams.set(userId, all);
      if (all.length > MOST) all[0]();
      send(`retry: 3000\nevent: ready\ndata: {"ok":true}\n\n`);
    },
    cancel: () => stop()
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' } });
}
