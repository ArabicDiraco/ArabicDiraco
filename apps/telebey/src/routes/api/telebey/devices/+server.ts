import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { stopPhones } from '$lib/server/cloudDropbox';
import { revokeUserApiKey } from '$lib/server/cloudStore';
import { visitor } from '$lib/server/limit';
import { note } from '$lib/server/securityLog';
import { endDevices, listDevices } from '$lib/server/sessions';

/** The phones and computers where the member is signed in. Admin gives `?user=`. */
export const GET: RequestHandler = async ({ url, locals }) => {
  const other = locals.admin && url.searchParams.get('user');
  if (!other && !locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  return json({ items: await listDevices(other || locals.user!.id, locals.user?.session) }, { headers: { 'cache-control': 'no-store' } });
};

/** With everything else that gets in without a sign-in. Otherwise a thief who was signed in could still be in. */
async function endAll(userId: string, keep?: string, why?: 'admin'): Promise<number> {
  await Promise.all([stopPhones(userId), revokeUserApiKey(userId)]);
  return endDevices(userId, { keep, why });
}

/** Signs one of them out with `?id=`, or all the others with `?others=1`. Admin can end every one of them with `?user=`. */
export const DELETE: RequestHandler = async (event) => {
  const { url, locals } = event;
  const other = locals.admin && url.searchParams.get('user');
  if (other) {
    const ended = await endAll(other, '', 'admin');
    void note('member.ended-devices', { who: other, address: visitor(event).ip, target: locals.admin!.name, details: { ended, by: 'admin' } });
    return json({ ended });
  }
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const id = url.searchParams.get('id') ?? '';
  if (!id && url.searchParams.get('others') !== '1') return json({ error: 'Which device?' }, { status: 400 });
  const ended = await (id ? endDevices(locals.user.id, { id }) : endAll(locals.user.id, locals.user.session));
  if (ended) void note('member.ended-devices', { who: locals.user.id, address: visitor(event).ip, details: { ended } });
  return json({ ended });
};
