import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPlatformStats, listAuditLogs } from '$lib/server/telebeyStore';
import { goLiveChecks } from '$lib/server/goLive';
import { waitingIncidents } from '$lib/server/incidents';
import { todo } from '$lib/server/simFlow';
import { cardPaymentsOn, deliveryCents } from '$lib/server/payments';
import { probeUpstreams } from '$lib/server/apigateBridge';

export const GET: RequestHandler = async () => {
  const [stats, upstreams, recentLogs, tasks, checks, incidents] = await Promise.all([
    getPlatformStats(),
    probeUpstreams(),
    listAuditLogs(20),
    todo(),
    goLiveChecks(),
    waitingIncidents()
  ]);

  return json({
    status: 'ok',
    service: 'telebey-apigate',
    timestamp: new Date().toISOString(),
    stats,
    todo: { ...tasks, incidents: incidents.open },
    setup: { cardPayments: cardPaymentsOn(), deliveryPrice: deliveryCents(), mustDo: checks.filter((c) => c.state === 'must').length },
    upstreams,
    recentLogs
  });
};
