import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateBearerApiKey } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ request, getClientAddress }) => {
  const auth = request.headers.get('authorization');
  if (!auth || !auth.startsWith('Bearer ')) {
    return json(
      { error: "Unauthorized. Missing Authorization header. Use 'Bearer <API_KEY>'." },
      { status: 401 }
    );
  }
  const token = auth.slice(7).trim();
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    (() => {
      try {
        return getClientAddress();
      } catch {
        return '127.0.0.1';
      }
    })();

  const result = validateBearerApiKey(token, ip, '/api/protected', 'GET');
  if (!result.ok) {
    return json({ error: result.error }, { status: result.status });
  }

  return json({
    message: 'Success! Authenticated against CrypterChat Server Hub.',
    data: {
      keyId: result.keyRecord!.id,
      ownerName: result.keyRecord!.ownerName,
      status: result.keyRecord!.status,
      scopes: result.keyRecord!.accessScopes,
      timestamp: new Date().toISOString()
    }
  });
};
