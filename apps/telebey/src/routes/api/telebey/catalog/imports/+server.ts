import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { controlImportJob, getCatalogOverview, getImportJob, OPEN_ICECAT_SEED_TARGETS, runImportJob } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ url }) => {
  try {
    const jobId = url.searchParams.get('jobId');
    if (jobId) {
      const job = await getImportJob(jobId);
      if (!job) return json({ error: 'Import job not found.' }, { status: 404 });
      return json({ job }, { headers: { 'cache-control': 'no-store' } });
    }
    const overview = await getCatalogOverview();
    return json(
      {
        jobs: overview.jobs,
        failedQueue: overview.failedQueue,
        seedTargetsCount: OPEN_ICECAT_SEED_TARGETS.length,
        seedTargets: OPEN_ICECAT_SEED_TARGETS
      },
      { headers: { 'cache-control': 'no-store' } }
    );
  } catch (err) {
    return sorry(err, 'Could not load import jobs.');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'run');
    const actor = locals.admin?.name || 'admin';

    if (action === 'pause' || action === 'resume') {
      const jobId = String(body.jobId ?? '').trim();
      if (!jobId) return json({ error: 'jobId is required.' }, { status: 400 });
      const job = await controlImportJob(jobId, action);
      return json({ job });
    }

    const sourceId = (body.sourceId as 'open_icecat' | 'techspecs' | 'suppliers' | 'manufacturers') || 'open_icecat';
    const job = await runImportJob({
      sourceId,
      mode: (body.mode as 'seed_batch' | 'lookup' | 'feed') || 'seed_batch',
      brandFilter: body.brandFilter ? String(body.brandFilter) : undefined,
      categoryFilter: body.categoryFilter ? String(body.categoryFilter) : undefined,
      query: body.query ? String(body.query) : undefined,
      targets: Array.isArray(body.targets)
        ? (body.targets as Array<{ gtin?: string; brand?: string; productCode?: string; categoryHint?: string }>)
        : undefined,
      feedFormat: body.feedFormat as 'json' | 'csv' | 'xml' | undefined,
      feedContent: body.feedContent ? String(body.feedContent) : undefined,
      downloadImages: body.downloadImages !== undefined ? Boolean(body.downloadImages) : true,
      maxImagesPerProduct: body.maxImagesPerProduct !== undefined ? Number(body.maxImagesPerProduct) : 4,
      actor
    });

    return json({ job }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Import job failed.');
  }
};
