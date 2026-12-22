import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listAuditLogs } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ url }) => {
  const limit = Number(url.searchParams.get('limit') || '50');
  const items = await listAuditLogs(Number.isFinite(limit) ? limit : 50);
  return json({ items });
};
