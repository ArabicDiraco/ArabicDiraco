import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { permissionsForRole, roleOfLocals } from '$lib/server/core/rbac';
import { endDevices, endHere, listDevices } from '$lib/server/sessions';

/** /api/v1/auth — Session inspection, RBAC role & permissions, active device sessions, and revocation. */
export const GET: RequestHandler = async (event) => {
  const role = roleOfLocals(event.locals);
  const authenticated = Boolean(event.locals.user || event.locals.admin);
  const devices = event.locals.user ? await listDevices(event.locals.user.id, event.locals.user.session) : [];

  return v1Ok(
    event,
    {
      authenticated,
      role,
      permissions: role ? [...permissionsForRole(role)] : [],
      loginUrl: `${siteUrl()}/login`,
      user: event.locals.user
        ? {
            id: event.locals.user.id,
            email: event.locals.user.email,
            displayName: event.locals.user.displayName,
            emailVerified: event.locals.user.sure
          }
        : null,
      admin: event.locals.admin
        ? { id: event.locals.admin.id, name: event.locals.admin.name, role: event.locals.admin.role }
        : null,
      sessions: devices
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

export const DELETE: RequestHandler = async (event) => {
  if (!event.locals.user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const body = (await event.request.json().catch(() => ({}))) as { all?: boolean; sessionId?: string };
  if (body.all) {
    const revoked = await endDevices(event.locals.user.id, { keep: event.locals.user.session, why: 'ended' });
    return v1Ok(event, { revokedOtherSessions: revoked }, 200, { 'cache-control': 'private, no-store' });
  }
  if (body.sessionId) {
    const revoked = await endDevices(event.locals.user.id, { id: body.sessionId, why: 'ended' });
    return v1Ok(event, { revoked }, 200, { 'cache-control': 'private, no-store' });
  }
  await endHere(event, true);
  return v1Ok(event, { signedOut: true }, 200, { 'cache-control': 'private, no-store' });
};
