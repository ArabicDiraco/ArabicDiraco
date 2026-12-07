import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
  const token = url.searchParams.get('token');
  const email = url.searchParams.get('email');
  if (!token || !email) {
    throw redirect(303, '/login');
  }
  return { token, email };
};

export const actions: Actions = {
  default: async ({ request, fetch }) => {
    const formData = await request.formData();
    const token = formData.get('token')?.toString();
    const email = formData.get('email')?.toString();
    const newPassword = formData.get('password')?.toString();

    if (!token || !email || !newPassword) {
      return fail(400, { error: 'Please enter a valid new password.' });
    }

    try {
      const apiUrl = process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';
      const res = await fetch(`${apiUrl}/api/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token, newPassword })
      });

      if (!res.ok) {
        return fail(400, { error: 'Failed to reset password. The link may have expired.' });
      }
    } catch {
      return fail(500, { error: 'An unexpected server error occurred.' });
    }

    throw redirect(303, '/login?reset=success');
  }
};
