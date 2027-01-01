import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { joinWaitlist } from '$lib/server/waitlist';

export const actions: Actions = {
  default: async (event) => {
    const { request, locals } = event;
    const email = String((await request.formData()).get('email') ?? '').trim().toLowerCase();
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(400, { error: 'Enter your full email address.', email });
    if (tooMany(event, 'waitlist', 5)) return fail(429, { error: TOO_MANY, email });
    await joinWaitlist(email, locals.market.country, locals.lang);
    return { joined: true, email };
  }
};
