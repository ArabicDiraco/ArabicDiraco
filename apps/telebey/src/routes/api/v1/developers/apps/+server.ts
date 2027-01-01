import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  ALLOWED_DEV_SCOPES,
  approveProductionApp,
  createDeveloperApp,
  listDeveloperApps,
  revokeDeveloperApp,
  rotateAppSecret,
  type DevEnvironment
} from '$lib/server/developers/devApps';

/** GET /api/v1/developers/apps — List developer's own applications (reusing Telebey auth) or all apps for Admin. */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'customers:read_all');
  const user = event.locals.user;
  if (!user && !isAdmin) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in to Telebey to manage developer applications.');

  const apps = await listDeveloperApps(isAdmin ? null : user!.id);
  return v1Ok(event, { scope: isAdmin ? 'admin' : 'developer', allowedScopes: ALLOWED_DEV_SCOPES, count: apps.length, apps }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/developers/apps — Create app, rotate secret, revoke app, or Admin-approve production access. */
export const POST: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'governance:approve');
  const user = event.locals.user;
  if (!user && !isAdmin) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'create' | 'rotate_secret' | 'revoke' | 'approve_production';
    appId?: string;
    name?: string;
    description?: string;
    companyName?: string;
    environment?: DevEnvironment;
    scopes?: string[];
  };
  const actorId = user?.id ?? event.locals.admin?.id ?? 'admin';
  const actorEmail = user?.email ?? event.locals.admin?.name ?? 'admin@telebey.com';

  try {
    if (body.action === 'approve_production') {
      if (!isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Only authorized administrators can approve production API access.');
      if (!body.appId) return v1Error(event, 400, 'VALIDATION_ERROR', 'appId is required.');
      const app = await approveProductionApp(body.appId, actorEmail);
      return v1Ok(event, { app }, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'rotate_secret') {
      if (!body.appId) return v1Error(event, 400, 'VALIDATION_ERROR', 'appId is required.');
      const rotated = await rotateAppSecret(body.appId, actorId, isAdmin);
      return v1Ok(
        event,
        { ...rotated, warning: 'Store this new clientSecret now — it will never be shown again.' },
        200,
        { 'cache-control': 'private, no-store' }
      );
    }

    if (body.action === 'revoke') {
      if (!body.appId) return v1Error(event, 400, 'VALIDATION_ERROR', 'appId is required.');
      const revoked = await revokeDeveloperApp(body.appId, actorId, isAdmin);
      return v1Ok(event, { app: revoked }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.name) return v1Error(event, 400, 'VALIDATION_ERROR', 'name is required.');
    const created = await createDeveloperApp({
      ownerUserId: actorId,
      ownerEmail: actorEmail,
      companyName: body.companyName,
      name: body.name,
      description: body.description,
      environment: body.environment,
      scopes: body.scopes
    });

    return v1Ok(
      event,
      {
        ...created,
        warning: 'Store clientSecret securely now — only its SHA-256 hash is stored.'
      },
      201,
      { 'cache-control': 'private, no-store' }
    );
  } catch (err) {
    return v1Error(event, 400, 'DEV_APP_ERROR', err instanceof Error ? err.message : 'Application action failed.');
  }
};
