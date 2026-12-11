import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { ApiError, createApi, type Api } from './api';

export function apiFor(event: Pick<RequestEvent, 'fetch' | 'locals'>): Api {
  return createApi(event.fetch, event.locals.token);
}

/** For load functions: an API refusal becomes the matching error page; an expired session goes back to sign-in. */
export async function guard<T>(event: Pick<RequestEvent, 'url'>, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) redirect(303, `/login?next=${encodeURIComponent(event.url.pathname)}`);
      error(e.status >= 400 && e.status < 600 ? e.status : 500, { message: e.message, code: e.code });
    }
    throw e;
  }
}

/** For form actions: an API refusal goes back to the form with its message, keeping what the person typed. */
export async function act<T, K extends Record<string, unknown> = Record<never, never>>(work: () => Promise<T>, keep: K = {} as K) {
  try {
    return { ok: true as const, result: await work() };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) redirect(303, '/login');
      return { ok: false as const, failure: fail(e.status, { error: e.message, code: e.code, problems: problems(e.details), ...keep }) };
    }
    throw e;
  }
}

export function str(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === 'string' ? v.trim() : '';
}

export function opt(form: FormData, name: string): string | undefined {
  return str(form, name) || undefined;
}

/** Field messages from the API's validation details ({ field: "message" } or { field: ["message"] }). */
export function problems(details: unknown): string[] {
  if (!details || typeof details !== 'object') return [];
  const out: string[] = [];
  for (const v of Object.values(details as Record<string, unknown>)) {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) for (const x of v) if (typeof x === 'string') out.push(x);
  }
  return out.slice(0, 8);
}
