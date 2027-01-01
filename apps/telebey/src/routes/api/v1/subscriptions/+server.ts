import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  applySubscriptionTransition,
  getSubscriptionHistory,
  getSubscriptionMetaMap,
  inferSubscriptionModel,
  type SubscriptionAction,
  type SubscriptionModel
} from '$lib/server/global/subscriptionEngine';
import { ownedBy } from '$lib/server/ownEmail';
import { listSims } from '$lib/server/telebeyStore';

/** GET /api/v1/subscriptions — Unified telecom subscriptions with global lifecycle models & optional history. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  const isAdmin = canLocals(event.locals, 'customers:read_all');
  if (!user && !isAdmin) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const historyFor = event.url.searchParams.get('historyFor');
  if (historyFor) {
    const history = await getSubscriptionHistory(historyFor);
    return v1Ok(event, { subscriptionId: historyFor, count: history.length, history }, 200, { 'cache-control': 'private, no-store' });
  }

  const sims = (await listSims(user ? ownedBy(user) : undefined)).filter((s) => !s.hidden);
  const metaMap = await getSubscriptionMetaMap(sims.map((s) => s.id));
  const now = Date.now();

  const subscriptions = sims.map((s) => {
    const meta = metaMap.get(s.id);
    return {
      id: s.id,
      iccid: s.iccid,
      simType: s.simType,
      planId: s.planId,
      planName: s.planName,
      nickname: s.nickname,
      status: meta?.lifecycleState ?? s.status,
      simStatus: s.status,
      model: meta?.model ?? inferSubscriptionModel(s),
      autoRenew: meta?.autoRenew ?? false,
      expired: Boolean(s.expiresAt && Date.parse(s.expiresAt) < now),
      dataUsedMb: s.dataUsedMb,
      dataLimitMb: s.planDataLimitMb,
      activatedAt: s.activatedAt,
      expiresAt: s.expiresAt,
      canceledAt: meta?.canceledAt ?? null,
      country: s.country,
      network: s.network
    };
  });

  return v1Ok(event, { count: subscriptions.length, subscriptions }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/subscriptions — Auditable subscription lifecycle actions (activate, renew, suspend, reactivate, cancel, change_plan). */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  const isAdmin = canLocals(event.locals, 'customers:manage') || canLocals(event.locals, 'telecom:provision');
  if (!user && !isAdmin) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as {
    subscriptionId?: string;
    action?: SubscriptionAction;
    model?: SubscriptionModel;
    autoRenew?: boolean;
    newPlanId?: string;
    note?: string;
  };

  if (!body.subscriptionId || !body.action) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'subscriptionId and action are required.');
  }

  try {
    const result = await applySubscriptionTransition({
      subscriptionId: body.subscriptionId,
      ownerId: user?.id ?? event.locals.admin?.id ?? 'admin',
      ownerEmail: user?.email,
      isAdmin,
      action: body.action,
      model: body.model,
      autoRenew: body.autoRenew,
      newPlanId: body.newPlanId,
      note: body.note,
      actor: user?.email ?? event.locals.admin?.name ?? 'admin'
    });
    return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'SUBSCRIPTION_TRANSITION_ERROR', err instanceof Error ? err.message : 'Subscription update failed.');
  }
};
