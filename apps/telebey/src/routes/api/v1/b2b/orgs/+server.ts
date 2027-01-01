import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  addB2bMember,
  getB2bOrg,
  getB2bOrgByPartnerId,
  listB2bMembers,
  listB2bOrgs,
  registerB2bOrg,
  setB2bVerificationStatus,
  type B2bOrganization,
  type OrgTeamRole,
  type OrgVerificationStatus,
  type ResellerLevel
} from '$lib/server/b2b/resellerHierarchy';
import { canLocals } from '$lib/server/core/rbac';
import { authenticatePartner } from '$lib/server/global/partnerEngine';

/**
 * GET /api/v1/b2b/orgs — Multi-tenant B2B organizations & team members.
 * Strict tenant isolation: partner keys can ONLY read their own organization & direct sub-resellers.
 */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'customers:read_all') || canLocals(event.locals, 'system:config');
  const orgIdParam = event.url.searchParams.get('orgId');

  if (isAdmin) {
    if (orgIdParam) {
      const org = await getB2bOrg(orgIdParam);
      if (!org) return v1Error(event, 404, 'ORG_NOT_FOUND', 'Organization not found.');
      const [members, children] = await Promise.all([listB2bMembers(org.id), listB2bOrgs(org.id)]);
      return v1Ok(event, { scope: 'admin', org, members, subResellers: children }, 200, { 'cache-control': 'private, no-store' });
    }
    const orgs = await listB2bOrgs();
    return v1Ok(event, { scope: 'admin', count: orgs.length, orgs }, 200, { 'cache-control': 'private, no-store' });
  }

  // Partner-scoped multi-tenant view
  const auth = await authenticatePartner(event, 'catalog:read');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const ownOrg = await getB2bOrgByPartnerId(auth.partner.id);
  if (!ownOrg) {
    return v1Ok(event, { scope: 'partner', org: null, members: [], subResellers: [] }, 200, { 'cache-control': 'private, no-store' });
  }

  // Enforce strict tenant isolation: partner cannot request another tenant's orgId!
  if (orgIdParam && orgIdParam !== ownOrg.id) {
    const requested = await getB2bOrg(orgIdParam);
    if (!requested || requested.parentOrgId !== ownOrg.id) {
      return v1Error(event, 403, 'TENANT_ISOLATION_VIOLATION', 'Cross-tenant organization access is denied.');
    }
    const members = await listB2bMembers(requested.id);
    return v1Ok(event, { scope: 'partner', org: requested, members, subResellers: [] }, 200, { 'cache-control': 'private, no-store' });
  }

  const [members, children] = await Promise.all([listB2bMembers(ownOrg.id), listB2bOrgs(ownOrg.id)]);
  return v1Ok(event, { scope: 'partner', org: ownOrg, members, subResellers: children }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/b2b/orgs — Register B2B org, verify/approve (Admin-only), or add team member. */
export const POST: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'customers:manage');
  if (!isAdmin) {
    return v1Error(event, 403, 'FORBIDDEN', 'Administrator permission required for B2B org onboarding/approval.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'register' | 'verify' | 'add_member';
    orgId?: string;
    name?: string;
    contactEmail?: string;
    registrationNumber?: string;
    vatId?: string;
    countryCode?: string;
    level?: ResellerLevel;
    parentOrgId?: string;
    partnerId?: string;
    commissionRatePct?: number;
    customMarkupPct?: number;
    currency?: B2bOrganization['currency'];
    creditLimitMinor?: number;
    verificationStatus?: OrgVerificationStatus;
    memberEmail?: string;
    memberName?: string;
    memberRole?: OrgTeamRole;
  };

  try {
    if (body.action === 'verify') {
      if (!body.orgId || !body.verificationStatus) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'orgId and verificationStatus are required.');
      }
      const updated = await setB2bVerificationStatus(body.orgId, body.verificationStatus);
      if (!updated) return v1Error(event, 404, 'ORG_NOT_FOUND', 'Organization not found.');
      return v1Ok(event, { org: updated }, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'add_member') {
      if (!body.orgId || !body.memberEmail || !body.memberRole) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'orgId, memberEmail, and memberRole are required.');
      }
      const member = await addB2bMember({
        orgId: body.orgId,
        email: body.memberEmail,
        displayName: body.memberName,
        role: body.memberRole
      });
      return v1Ok(event, { member }, 201, { 'cache-control': 'private, no-store' });
    }

    if (!body.name || !body.contactEmail) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'name and contactEmail are required.');
    }
    const org = await registerB2bOrg({
      name: body.name,
      contactEmail: body.contactEmail,
      registrationNumber: body.registrationNumber,
      vatId: body.vatId,
      countryCode: body.countryCode,
      level: body.level,
      parentOrgId: body.parentOrgId,
      partnerId: body.partnerId,
      commissionRatePct: body.commissionRatePct,
      customMarkupPct: body.customMarkupPct,
      currency: body.currency,
      creditLimitMinor: body.creditLimitMinor
    });
    return v1Ok(event, { org }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'B2B_ORG_ERROR', err instanceof Error ? err.message : 'Organization operation failed.');
  }
};
