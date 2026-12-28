import type { Stage } from './scene';

const asBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('No picture came out'))), 'image/png'));

/** What is on the stage now, as a PNG of this size. */
export function toPicture(stage: Stage, width: number, height: number): Promise<Blob> {
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = height;
  const back = stage.still({ width, height });
  try {
    // Straight away: a 3D canvas forgets its picture after the frame.
    copy.getContext('2d')!.drawImage(stage.canvas, 0, 0, width, height);
  } finally {
    back();
  }
  return asBlob(copy);
}

export const canvasPicture = asBlob;

/** The kind of video this browser can make. MP4 first: every phone and chat app plays it. Null when it can't make any. */
export function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return null;
  return ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** One round of "Play" as a video, in real time. `progress` runs from 0 to 1. */
export async function toVideo(stage: Stage, seconds: number, progress: (part: number) => void, stop: AbortSignal): Promise<Blob> {
  const type = videoType();
  if (!type) throw new Error('This browser cannot make a video');
  const release = stage.film({ width: 1080, height: 1080 });
  const stream = stage.canvas.captureStream(30);
  try {
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const ended = new Promise<void>((done, fail) => {
      recorder.onstop = () => done();
      recorder.onerror = () => fail(new Error('The video stopped'));
    });
    recorder.start(500);
    const from = performance.now();
    await new Promise<void>((done) => {
      const look = () => {
        const part = (performance.now() - from) / (seconds * 1000);
        progress(Math.min(1, part));
        if (part >= 1 || stop.aborted) done();
        else setTimeout(look, 100);
      };
      look();
    });
    recorder.stop();
    await ended;
    if (stop.aborted) throw new DOMException('Stopped', 'AbortError');
    return new Blob(parts, { type: type.split(';')[0] });
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    release();
  }
}

export type Handed = 'shared' | 'saved' | 'cancelled';

/** To the device. On a phone through its own share sheet, where "Save image" is; elsewhere as a download. */
export async function hand(blob: Blob, name: string): Promise<Handed> {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      // Not allowed here: then as a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}

export const ending = (blob: Blob) => (blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'png');
