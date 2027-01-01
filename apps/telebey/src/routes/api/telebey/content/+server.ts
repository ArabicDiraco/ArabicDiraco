import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { editorView, saveContent } from '$lib/server/siteContent';
import { sorry } from '$lib/server/sorry';

// Admin only, see adminAccess.ts.
export const GET: RequestHandler = async () => json(await editorView());

export const PUT: RequestHandler = async ({ request }) => {
  try {
    const body = (await request.json()) as { kind?: unknown; key?: unknown; value?: unknown };
    await saveContent(String(body.kind ?? ''), String(body.key ?? ''), String(body.value ?? ''), 'admin');
    return json({ saved: true });
  } catch (err) {
    return sorry(err, 'Could not save.');
  }
};
