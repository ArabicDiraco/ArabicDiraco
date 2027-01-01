import { getHeader, getRequestURL, type H3Event } from 'h3';

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
/**
 * What answers before somebody is signed in: exactly these, written exactly like this. Every other address under /api asks for the
 * password and the second step right here, so a new one can't be open by accident. What it lets an editor do is still its own check.
 */
const OPEN = new Set(['/api/health', '/api/session', '/api/session/door', '/api/setup/status', '/api/setup/install']);
const isApi = (event: H3Event): boolean => [event.path, getRequestURL(event).pathname].some((path) => /^\/+api(?:[/?]|$)/i.test(path));

function refusal(event: H3Event): [number, string] | null {
  const { pathname } = getRequestURL(event);
  if (pathname === '/api/health') return null;
  if (!METHODS.has(event.method)) return [405, 'This address doesn’t take that.'];
  // Under another name this isn't Admin. That stops websites that point their own name at this server.
  if (ownOrigin() && getHeader(event, 'host') !== new URL(ownOrigin()).host) return [421, 'This isn’t the address of Admin.'];
  const site = getHeader(event, 'sec-fetch-site');
  const elsewhere = !!site && site !== 'same-origin' && site !== 'none';
  if (event.method === 'GET' || event.method === 'HEAD') return elsewhere && pathname.startsWith('/api/') ? [403, 'This came from another website, so we stopped it.'] : null;
  // Every browser says where something was sent from. Who doesn't say it isn't one of our pages.
  return getHeader(event, 'origin') !== originOf(event) || elsewhere ? [403, 'This came from another website, so we stopped it.'] : null;
}

/** Before anything else: refuses what doesn't come from our own pages or from somebody who isn't inside, and gives the pages their way to Arabic Diraco. */
export default defineEventHandler(async (event) => {
  const no = refusal(event);
  if (no) {
    setResponseStatus(event, no[0]);
    return { error: no[1] };
  }
  event.context.admin = { api: (address, init) => askApi(event, address, init), session: () => sessionOf(event), setup: setupStatus };
  if (!isApi(event) || OPEN.has(event.path.replace(/\?.*/s, ''))) return;
  try {
    await needInside(event);
  } catch (err) {
    return refuse(event, err);
  }
});

declare module 'h3' {
  interface H3EventContext {
    /** For pages that this server makes, so they go through the same checks as the browser. */
    admin: {
      api: (address: string, init?: Parameters<typeof askApi>[2]) => Promise<Response>;
      session: () => ReturnType<typeof sessionOf>;
      setup: typeof setupStatus;
    };
  }
}
