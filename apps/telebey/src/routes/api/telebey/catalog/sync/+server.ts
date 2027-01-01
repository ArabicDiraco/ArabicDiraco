import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listSyncSchedules, triggerSyncSchedule, updateSyncSchedule } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const sync = await listSyncSchedules();
    return json(sync, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not load synchronization schedules.');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'trigger');
    const scheduleId = String(body.scheduleId ?? '').trim();
    if (!scheduleId) return json({ error: 'scheduleId is required.' }, { status: 400 });

    if (action === 'update') {
      const sync = await updateSyncSchedule(scheduleId, {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
        intervalMinutes: body.intervalMinutes !== undefined ? Number(body.intervalMinutes) : undefined
      });
      return json(sync);
    }

    const result = await triggerSyncSchedule(scheduleId, locals.admin?.name || 'admin');
    const sync = await listSyncSchedules();
    return json({ result, ...sync });
  } catch (err) {
    return sorry(err, 'Could not run or update sync schedule.');
  }
};
