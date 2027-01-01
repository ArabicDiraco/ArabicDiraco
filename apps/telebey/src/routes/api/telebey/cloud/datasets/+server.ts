import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCloudDataset, listCloudDatasets } from '$lib/server/cloudCatalog';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') ?? '';
  const source = url.searchParams.get('source') ?? 'all';
  const format = url.searchParams.get('format') ?? 'all';
  const limit = Number(url.searchParams.get('limit') ?? 60);
  const docs = await listCloudDatasets({ q, source, format, limit });
  return json({ docs, totalDocs: docs.length });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Please sign in to publish a dataset.' }, { status: 401 });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const dataset = await createCloudDataset(
      {
        name: String(body.name ?? ''),
        slug: body.slug ? String(body.slug) : undefined,
        publisher: body.publisher ? String(body.publisher) : undefined,
        summary: String(body.summary ?? ''),
        source: body.source ? String(body.source) : undefined,
        format: body.format ? String(body.format) : undefined,
        version: body.version ? String(body.version) : undefined,
        license: body.license ? String(body.license) : undefined,
        rowCount: typeof body.rowCount === 'number' ? body.rowCount : undefined,
        columnCount: typeof body.columnCount === 'number' ? body.columnCount : undefined,
        sizeBytes: typeof body.sizeBytes === 'number' ? body.sizeBytes : undefined,
        tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
        schemaColumns: Array.isArray(body.schemaColumns)
          ? (body.schemaColumns as { column: string; type: string; description: string }[])
          : undefined,
        sampleData: body.sampleData ? String(body.sampleData) : undefined,
        downloadUrl: body.downloadUrl ? String(body.downloadUrl) : undefined,
        datasetCard: body.datasetCard ? String(body.datasetCard) : undefined,
        cloudFileHash: body.cloudFileHash ? String(body.cloudFileHash) : undefined
      },
      { id: user.id, email: user.email, displayName: user.displayName, role: user.role }
    );
    return json({ ok: true, dataset }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not publish dataset.' }, { status: 400 });
  }
};
