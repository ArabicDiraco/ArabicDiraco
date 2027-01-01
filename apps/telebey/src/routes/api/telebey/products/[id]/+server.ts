import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteProduct, updateProduct } from '$lib/server/telebeySiteStore';
import { sorry } from '$lib/server/sorry';

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    const item = await updateProduct(params.id, body, 'admin');
    if (!item) return json({ error: 'Product not found.' }, { status: 404 });
    return json({ item });
  } catch (err) {
    return sorry(err, 'Could not update product.');
  }
};

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deleteProduct(params.id, 'admin');
  if (!ok) return json({ error: 'Product not found.' }, { status: 404 });
  return json({ deleted: true });
};
