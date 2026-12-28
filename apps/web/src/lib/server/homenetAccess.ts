/**
 * What anyone may do with this site's copy of the HomeNet API. Managing listings, advisors and
 * requests happens in Admin, which talks to the HomeNet site itself (`apps/homenet`, adminAccess.ts),
 * so everything else is closed here. A new route stays closed until it is added.
 */
const PUBLIC: Record<string, string[]> = {
  '/api/homenet/properties': ['GET'],
  '/api/homenet/properties/[id]': ['GET'],
  '/api/homenet/agents': ['GET'],
  '/api/homenet/stats': ['GET'],
  '/api/homenet/leads': ['POST'],
  // Checks the member's own login.
  '/api/homenet/favorites': ['GET', 'POST']
};

export function homenetClosed(routeId: string | null, method: string, query: URLSearchParams): boolean {
  if (!routeId?.startsWith('/api/homenet')) return false;
  const verb = method === 'HEAD' ? 'GET' : method;
  if (!PUBLIC[routeId]?.includes(verb)) return true;
  // Listings that are not online.
  const status = query.get('status');
  return verb === 'GET' && (query.has('all') || (!!status && status !== 'active'));
}
