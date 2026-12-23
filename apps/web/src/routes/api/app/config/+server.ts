import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appConfig } from '$lib/server/appConfig';
import { appLoginAvailable } from '$lib/server/appLogin';
import { canLogIn } from '$lib/server/loginWays';

/** What administrators set for the app. The app keeps the last answer and starts with it when this fails. */
export const GET: RequestHandler = async () => {
  const config = await appConfig();
  if (!config) return json({ error: 'The app settings are not available.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  return json(
    { ...config, features: { ...config.features, login: config.features.login && appLoginAvailable() && canLogIn() } },
    { headers: { 'cache-control': 'public, max-age=30' } }
  );
};
