import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { listSimLifecycles, provisionSimLifecycle, transitionSimLifecycle } from '$lib/server/telecom/simLifecycle';

/** GET /api/v1/telecom/lifecycle — List Physical SIM & GSMA eSIM RSP lifecycles (Admin/Operator). */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'telecom:provision') && !canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Telecom operator or admin permission required.');
  }
  const items = await listSimLifecycles(100);
  return v1Ok(event, { count: items.length, lifecycles: items }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/telecom/lifecycle — Provision or transition Physical SIM / eSIM RSP lifecycle. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'telecom:provision') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires telecom:provision permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    mode?: 'provision' | 'transition';
    simKind?: 'physical' | 'esim';
    iccid?: string;
    eid?: string;
    providerId?: string;
    countryCode?: string;
    subscriberRef?: string;
    action?: 'release' | 'download' | 'install' | 'activate' | 'suspend' | 'reactivate' | 'replace' | 'delete' | 'terminate';
    replacementIccid?: string;
    note?: string;
  };
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'operator';

  try {
    if (body.mode === 'transition') {
      if (!body.iccid || !body.action) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'iccid and action are required for transition.');
      }
      const updated = await transitionSimLifecycle({
        iccid: body.iccid,
        action: body.action,
        replacementIccid: body.replacementIccid,
        eid: body.eid,
        note: body.note,
        actor
      });
      return v1Ok(event, { lifecycle: updated }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.simKind || !body.iccid || !body.providerId) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'simKind, iccid, and providerId are required.');
    }
    const created = await provisionSimLifecycle({
      simKind: body.simKind,
      iccid: body.iccid,
      eid: body.eid,
      providerId: body.providerId,
      countryCode: body.countryCode,
      subscriberRef: body.subscriberRef,
      actor
    });
    return v1Ok(event, { lifecycle: created }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'LIFECYCLE_ERROR', err instanceof Error ? err.message : 'SIM/eSIM lifecycle operation failed.');
  }
};
