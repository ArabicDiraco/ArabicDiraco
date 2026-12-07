import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  return {};
};

export const actions: Actions = {
  default: async ({ request, fetch }) => {
    const formData = await request.formData();
    const email = formData.get('email')?.toString()?.trim();

    if (!email) {
      return fail(400, { error: 'Please enter your email address.', email: '' });
    }

    try {
      const apiUrl = process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';
      await fetch(`${apiUrl}/api/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
    } catch {
      // Regardless of failure/success, show neutral security confirmation message
    }

    return {
      success: true,
      message: 'If an account exists with that email, a password reset link has been sent.'
    };
  }
};
