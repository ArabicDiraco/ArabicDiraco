/** Small pictures for lists, made in the browser. The server never opens a picture itself. */

const EDGE = 480;
const MOST = 96 * 1024;

const jpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));

async function draw(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  if (!width || !height) return null;
  const scale = Math.min(1, EDGE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Pictures without a background would turn black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.74, 0.55, 0.35]) {
    const blob = await jpeg(canvas, quality);
    if (blob && blob.size <= MOST) return blob;
  }
  return null;
}

const heard = (target: EventTarget, name: string) => new Promise<void>((done) => target.addEventListener(name, () => done(), { once: true }));
const late = (ms: number) => new Promise<never>((_, fail) => setTimeout(() => fail(new Error('late')), ms));

async function fromImage(url: string): Promise<Blob | null> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return draw(img, img.naturalWidth, img.naturalHeight);
}

async function fromVideo(url: string): Promise<Blob | null> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    const ready = heard(video, 'loadeddata');
    video.src = url;
    await ready;
    // The first moment is often black.
    const there = heard(video, 'seeked');
    video.currentTime = Math.min(1, (Number.isFinite(video.duration) ? video.duration : 0) / 3);
    await there;
    return await draw(video, video.videoWidth, video.videoHeight);
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

/** One at a time. A phone with a hundred photos would run out of memory otherwise. */
let line: Promise<unknown> = Promise.resolve();

/** From a file, or from the address of one on our own site. Null when this browser can't show it. */
export function smallPicture(file: Blob | string, kind: 'image' | 'video'): Promise<Blob | null> {
  const job = async () => {
    const url = typeof file === 'string' ? file : URL.createObjectURL(file);
    try {
      return await Promise.race([kind === 'image' ? fromImage(url) : fromVideo(url), late(typeof file === 'string' ? 30_000 : 8000)]);
    } catch {
      return null;
    } finally {
      if (typeof file !== 'string') URL.revokeObjectURL(url);
    }
  };
  const next = line.then(job, job);
  line = next;
  return next;
}

/** For a file that is already in Cloud. New files bring theirs along, see send.ts. */
export async function saveSmallPicture(file: { hash: string; updatedAt: string }, picture: Blob): Promise<boolean> {
  const res = await fetch(`/api/telebey/cloud/thumb/${file.hash}?of=${encodeURIComponent(file.updatedAt)}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: picture }).catch(() => null);
  return !!res?.ok;
}
