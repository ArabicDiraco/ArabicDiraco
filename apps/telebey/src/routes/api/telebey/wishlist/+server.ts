import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listUserWishlist, removeUserWishlist, toggleUserWishlist } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ items: [] });
  const items = await listUserWishlist(locals.user.id);
  return json({ items });
};

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = await request.json();
    const res = await toggleUserWishlist(locals.user.id, {
      productId: String(body.productId ?? ''),
      productName: String(body.productName ?? ''),
      variantName: String(body.variantName ?? ''),
      unitPrice: Number(body.unitPrice ?? 0),
      image: String(body.image ?? '')
    });
    return json(res);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not update wishlist.' }, { status: 400 });
  }
};

export const DELETE: RequestHandler = async ({ url, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const productId = url.searchParams.get('productId') || '';
  const items = await removeUserWishlist(locals.user.id, productId);
  return json({ items });
};
