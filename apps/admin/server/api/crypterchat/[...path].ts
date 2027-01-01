import {
  createError,
  defineEventHandler,
  getCookie,
  getHeader,
  getRequestURL,
  readRawBody,
  setResponseHeader,
  setResponseStatus,
} from 'h3';

/**
 * Proxies Diraco Admin requests to the CrypterChat backend API
 * with the signed-in administrator's access token.
 */
export default defineEventHandler(async (event) => {
  const token = getCookie(event, 'arabicdiraco_admin_token');
  if (!token) throw createError({ statusCode: 401, data: { error: 'Sign in to Admin first.' } });

  const segments = (event.context.params?.path || '').split('/').map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return '..';
    }
  });
  if (!segments.every((s) => /^[\w.-]+$/.test(s) && !/^\.+$/.test(s))) {
    throw createError({ statusCode: 404, data: { error: 'Not found.' } });
  }

  const base = (process.env.CRYPTERCHAT_API_URL || 'http://localhost:3007').replace(/\/+$/, '');
  const method = event.method || 'GET';
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readRawBody(event, false);

  let res: Response;
  try {
    res = await fetch(`${base}/api/crypterchat/${segments.join('/')}${getRequestURL(event).search}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        ...(body ? { 'content-type': getHeader(event, 'content-type') || 'application/json' } : {}),
      },
      body: body ? new Uint8Array(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw createError({ statusCode: 503, data: { error: 'CrypterChat backend cannot be reached right now.' } });
  }

  setResponseStatus(event, res.status);
  setResponseHeader(event, 'cache-control', 'no-store');
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: 'CrypterChat backend returned an unexpected response.' };
  }
});
