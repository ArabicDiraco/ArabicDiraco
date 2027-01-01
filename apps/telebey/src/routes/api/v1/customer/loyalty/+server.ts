import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { applyReferralCode, getCustomerLoyaltyProfile } from '$lib/server/customer/loyaltyEngine';

/** GET /api/v1/customer/loyalty — Customer loyalty tier, referral code, rules & non-monetary regulatory notice. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const profile = await getCustomerLoyaltyProfile(user.id, user.email);
  return v1Ok(event, profile, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/customer/loyalty — Apply a referral code with self-referral, duplicate, and monthly velocity anti-abuse checks. */
export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const body = (await event.request.json().catch(() => ({}))) as { referralCode?: string };
  if (!body.referralCode?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'referralCode is required.');
  }

  try {
    const result = await applyReferralCode({
      referredUserId: user.id,
      referredEmail: user.email,
      referralCode: body.referralCode
    });
    return v1Ok(event, result, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Referral error.';
    if (msg.includes('SELF_REFERRAL_BLOCKED')) return v1Error(event, 400, 'SELF_REFERRAL_BLOCKED', msg);
    if (msg.includes('DUPLICATE_REFERRAL_BLOCKED')) return v1Error(event, 409, 'DUPLICATE_REFERRAL_BLOCKED', msg);
    if (msg.includes('REFERRAL_VELOCITY_LIMIT')) return v1Error(event, 429, 'REFERRAL_VELOCITY_LIMIT', msg);
    if (msg.includes('REFERRAL_CODE_NOT_FOUND')) return v1Error(event, 404, 'REFERRAL_CODE_NOT_FOUND', msg);
    return v1Error(event, 400, 'INVALID_REFERRAL_CODE', msg);
  }
};
