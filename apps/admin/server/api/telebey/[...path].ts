import { getHeader } from 'h3';

/** Passes a question on to the Telebey site, which checks by itself who asks and whether the second step was taken. */
export default defineAdminHandler(async (event) => {
  const path = restOf(event, '/api/telebey');
  // The second step has an address of its own, /api/session/door, because the pass must not reach a page.
  if (/^\/admin\/(?:door|report)(?:[/?]|$)/i.test(path)) throw new Refusal(404, 'Not found.');
  const body = await wholeBody(event);
  const res = await withKey(event, (token) => askTelebey(event, `/api/telebey${path}`, { method: event.method, token, pass: passOf(event), body, type: getHeader(event, 'content-type') }));
  if (res.status === 401 && !(await res.clone().json().catch(() => null))?.code) throw new Refusal(401, 'Sign in to Admin again.', 'SIGN_IN');
  return giveBack(event, res, 'The Telebey site');
});
