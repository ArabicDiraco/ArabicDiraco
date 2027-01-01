import { tx } from '$lib/i18n';

/** Talks to Cloud. Every sentence that comes back is English, to show with $t(). */
export interface Said { ok: boolean; status: number; body: Record<string, any>; error: string }

export async function call(method: string, path: string, body?: unknown): Promise<Said> {
  try {
    const res = await fetch(`/api/telebey/cloud${path}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const said = (await res.json().catch(() => ({}))) as Record<string, any>;
    return { ok: res.ok, status: res.status, body: said, error: res.ok ? '' : String(said.error || tx('Something went wrong. Try again.')) };
  } catch {
    return { ok: false, status: 0, body: {}, error: tx('No connection. Try again.') };
  }
}

export const act = (action: string, more: Record<string, unknown> = {}): Promise<Said> => call('POST', '/action', { action, ...more });

/** Older browsers and pages without https have no clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;opacity:0';
    (document.querySelector('dialog[open]') ?? document.body).append(box);
    box.select();
    const done = document.execCommand('copy');
    box.remove();
    return done;
  }
}
