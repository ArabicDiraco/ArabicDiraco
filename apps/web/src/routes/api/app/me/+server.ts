import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appUser, privateHeaders, requireAppUser } from '$lib/server/appLogin';
import { deleteAccount } from '$lib/server/deleteAccount';

export const GET: RequestHandler = async ({ request }) =>
  json({ user: appUser(await requireAppUser(request)) }, { headers: privateHeaders });

/** Deletes the account: everything this website keeps about the person. */
export const DELETE: RequestHandler = async ({ request }) => {
  await deleteAccount((await requireAppUser(request)).id);
  return json({ deleted: true }, { headers: privateHeaders });
};
