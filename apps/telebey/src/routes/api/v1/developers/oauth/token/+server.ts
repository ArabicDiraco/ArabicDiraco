import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { issueOAuthAccessToken } from '$lib/server/developers/devApps';

/** POST /api/v1/developers/oauth/token — OAuth 2.0 client_credentials scoped Bearer token endpoint. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    grant_type?: string;
    client_id?: string;
    client_secret?: string;
    scope?: string;
  };
  if (body.grant_type && body.grant_type !== 'client_credentials') {
    return v1Error(event, 400, 'UNSUPPORTED_GRANT_TYPE', 'Only grant_type="client_credentials" is supported on this endpoint.');
  }
  if (!body.client_id || !body.client_secret) {
    return v1Error(event, 400, 'INVALID_REQUEST', 'client_id and client_secret are required.');
  }

  const requestedScopes = body.scope ? body.scope.split(/[\s,]+/).filter(Boolean) : undefined;
  const issued = await issueOAuthAccessToken({
    clientId: body.client_id,
    clientSecret: body.client_secret,
    requestedScopes
  });
  if (!issued.ok) return v1Error(event, issued.status, issued.code, issued.message);

  return v1Ok(
    event,
    {
      token_type: issued.token_type,
      access_token: issued.access_token,
      expires_in: issued.expires_in,
      scope: issued.scope,
      environment: issued.environment
    },
    200,
    { 'cache-control': 'no-store' }
  );
};
