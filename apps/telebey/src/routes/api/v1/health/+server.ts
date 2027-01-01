import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { getDb } from '$lib/server/telebeyStore';
import { spnStatus, supplier } from '$lib/server/supplier';
import { telemetrySnapshot } from '$lib/server/telemetry';

export const GET: RequestHandler = async (event) => {
  try {
    const db = await getDb();
    await db.execute('SELECT 1');
    const activeSupplier = supplier();
    return v1Ok(
      event,
      {
        status: 'healthy',
        service: 'telebey-core',
        database: 'ok',
        provider: {
          connected: Boolean(activeSupplier),
          name: activeSupplier?.name ?? null
        },
        spn: spnStatus(),
        telemetry: telemetrySnapshot()
      },
      200,
      { 'cache-control': 'no-store' }
    );
  } catch {
    return v1Error(event, 503, 'DEPENDENCY_UNAVAILABLE', 'Database health check failed.');
  }
};
