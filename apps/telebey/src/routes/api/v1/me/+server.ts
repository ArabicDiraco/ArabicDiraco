import type { RequestHandler } from './$types';
import { listMobileDevices, v1Error, v1Ok } from '$lib/server/apiV1';
import { myOrders } from '$lib/server/cardPayment';
import { ownedBy } from '$lib/server/ownEmail';
import { listDevices } from '$lib/server/sessions';
import { getUserProfile } from '$lib/server/telebeySiteStore';
import { listSims } from '$lib/server/telebeyStore';

/** Unified Website + iOS + Android authenticated customer state. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const [profile, sims, orders, sessions, mobileDevices] = await Promise.all([
    getUserProfile(user),
    listSims(ownedBy(user)),
    myOrders(user),
    listDevices(user.id, user.session),
    listMobileDevices(user.id)
  ]);

  return v1Ok(
    event,
    {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        username: user.username,
        emailVerified: user.sure
      },
      profile,
      summary: {
        activeSims: sims.filter((s) => s.status === 'active').length,
        totalSims: sims.length,
        totalOrders: orders.length,
        activeSessions: sessions.length,
        registeredMobileDevices: mobileDevices.length
      },
      sims: sims.filter((s) => !s.hidden),
      orders: orders.slice(0, 20),
      mobileDevices
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
