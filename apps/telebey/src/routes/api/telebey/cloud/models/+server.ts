import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createCloudModel, listCloudModels } from '$lib/server/cloudCatalog';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') ?? '';
  const framework = url.searchParams.get('framework') ?? 'all';
  const task = url.searchParams.get('task') ?? 'all';
  const limit = Number(url.searchParams.get('limit') ?? 60);
  const docs = await listCloudModels({ q, framework, task, limit });
  return json({ docs, totalDocs: docs.length });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Please sign in to publish an AI model.' }, { status: 401 });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const model = await createCloudModel(
      {
        name: String(body.name ?? ''),
        slug: body.slug ? String(body.slug) : undefined,
        publisher: body.publisher ? String(body.publisher) : undefined,
        summary: String(body.summary ?? ''),
        task: body.task ? String(body.task) : undefined,
        framework: body.framework ? String(body.framework) : undefined,
        baseModel: body.baseModel ? String(body.baseModel) : undefined,
        version: body.version ? String(body.version) : undefined,
        stage: body.stage ? String(body.stage) : undefined,
        license: body.license ? String(body.license) : undefined,
        sizeBytes: typeof body.sizeBytes === 'number' ? body.sizeBytes : undefined,
        tags: Array.isArray(body.tags) ? body.tags.map(String) : undefined,
        metrics: Array.isArray(body.metrics) ? (body.metrics as { name: string; value: string }[]) : undefined,
        installCommand: body.installCommand ? String(body.installCommand) : undefined,
        downloadUrl: body.downloadUrl ? String(body.downloadUrl) : undefined,
        modelCard: body.modelCard ? String(body.modelCard) : undefined,
        cloudFileHash: body.cloudFileHash ? String(body.cloudFileHash) : undefined
      },
      { id: user.id, email: user.email, displayName: user.displayName, role: user.role }
    );
    return json({ ok: true, model }, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not publish model.' }, { status: 400 });
  }
};
