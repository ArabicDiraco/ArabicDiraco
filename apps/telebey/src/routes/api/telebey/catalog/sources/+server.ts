import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listCatalogSources, saveCatalogSource, testCatalogSource } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const sources = await listCatalogSources();
    return json({ sources }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not list catalog data sources.');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const sourceId = String(body.sourceId ?? '').trim();
    const action = String(body.action ?? 'save');
    if (!sourceId) return json({ error: 'sourceId is required.' }, { status: 400 });

    if (action === 'test') {
      const testResult = await testCatalogSource(sourceId);
      const sources = await listCatalogSources();
      return json({ testResult, sources });
    }

    const sources = await saveCatalogSource({
      sourceId,
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
      baseUrl: body.baseUrl !== undefined ? String(body.baseUrl) : undefined,
      credentials:
        body.credentials && typeof body.credentials === 'object'
          ? Object.fromEntries(Object.entries(body.credentials as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')]))
          : undefined,
      actor: locals.admin?.name || 'admin'
    });
    return json({ sources });
  } catch (err) {
    return sorry(err, 'Could not update or test catalog data source.');
  }
};
