import { getHeader } from 'h3';

/** Photos come as forms, which HomeNet only takes from its own pages, so those travel as plain bytes. */
const bodyHeaders = (type = 'application/json') =>
  type.startsWith('multipart/form-data') ? { 'content-type': 'application/octet-stream', 'x-form-type': type } : { 'content-type': type };

/**
 * Passes requests on to HomeNet with the administrator's own access token.
 * HomeNet checks that token itself, so calling it directly without one does not work either.
 */
export default defineAdminHandler(async (event) => {
  await needAdmin(event);
  const path = restOf(event, '/api/homenet');
  const body = await wholeBody(event, 60 * 1024 * 1024);
  const res = await withKey(event, (key) =>
    fetch(`${homenetBase()}/api/homenet${path}`, {
      method: event.method,
      headers: { accept: 'application/json', authorization: `Bearer ${key}`, ...(body ? bodyHeaders(getHeader(event, 'content-type')) : {}) },
      body: body as BodyInit | undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000)
    }).catch(() => { throw new Refusal(502, 'HomeNet cannot be reached right now.'); })
  );
  return giveBack(event, res, 'HomeNet');
});
