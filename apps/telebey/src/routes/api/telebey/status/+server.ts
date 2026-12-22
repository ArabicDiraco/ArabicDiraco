import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPlatformStats, listAuditLogs } from '$lib/server/telebeyStore';
import { probeUpstreams } from '$lib/server/apigateBridge';

export const GET: RequestHandler = async () => {
  const [stats, upstreams, recentLogs] = await Promise.all([
    getPlatformStats(),
    probeUpstreams(),
    listAuditLogs(20)
  ]);

  return json({
    status: 'ok',
    service: 'telebey-apigate',
    timestamp: new Date().toISOString(),
    stats,
    upstreams,
    recentLogs
  });
};
