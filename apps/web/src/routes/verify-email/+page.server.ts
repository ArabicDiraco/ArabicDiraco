import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, fetch }) => {
  const token = url.searchParams.get('token');
  const userId = url.searchParams.get('userId');

  if (!token || !userId) {
    return { status: 'invalid', message: 'Missing verification parameters.' };
  }

  try {
    const apiUrl = process.env.INTERNAL_ARABICDIRACO_API_URL || process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';
    const res = await fetch(`${apiUrl}/api/v1/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, userId })
    });

    if (res.ok) {
      return { status: 'success', message: 'Your email has been successfully verified.' };
    }
    return { status: 'error', message: 'Verification link has expired or is invalid.' };
  } catch {
    return { status: 'error', message: 'Failed to verify email. Please try again later.' };
  }
};
