import { env } from '$env/dynamic/private';

/** The platform API, reached server to server. The browser never talks to it and never sees a token. */
export const apiUrl = (env.ARABICDIRACO_API_URL || 'http://localhost:5000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;

export interface Api {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  del<T>(path: string): Promise<T>;
  raw(path: string): Promise<Response>;
}

export function createApi(fetchImpl: Fetch, token: string | null): Api {
  async function send<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const res = await call(method, path, body, extra);
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    if (!res.ok) throw toError(res.status, text);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  async function call(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Response> {
    const headers: Record<string, string> = { accept: 'application/json', ...extra };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      return await fetchImpl(`${apiUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000)
      });
    } catch (e) {
      throw new ApiError(503, 'API_UNAVAILABLE', 'The banking service cannot be reached right now.', String(e));
    }
  }

  return {
    get: (p) => send('GET', p),
    post: (p, b, h) => send('POST', p, b ?? {}, h),
    patch: (p, b) => send('PATCH', p, b ?? {}),
    del: (p) => send('DELETE', p),
    raw: (p) => call('GET', p)
  };
}

/** The platform answers `{ success: false, error: { code, message, details } }`; older endpoints `{ error: "…" }`. */
export function toError(status: number, text: string): ApiError {
  try {
    const body = JSON.parse(text);
    const e = body?.error;
    if (e && typeof e === 'object') return new ApiError(status, e.code ?? 'ERROR', e.message ?? 'Request failed.', e.details);
    if (typeof e === 'string') return new ApiError(status, 'ERROR', e);
    if (body?.title) return new ApiError(status, 'VALIDATION_ERROR', body.title, body.errors);
  } catch {
    /* not JSON */
  }
  return new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : 'ERROR', status === 401 ? 'Please sign in again.' : 'Request failed.');
}

/** Reads the expiry of a JWT without trusting it: only used to refresh a little before the API would refuse it. */
export function tokenExpiresAt(token: string): number | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const json = JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export const enc = encodeURIComponent;
