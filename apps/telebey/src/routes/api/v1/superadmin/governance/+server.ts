import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals, rbacMatrixSummary } from '$lib/server/core/rbac';
import {
  decideApprovalRequest,
  listApprovalRequests,
  listGovernanceAudit,
  verifyGovernanceAuditChain
} from '$lib/server/superadmin/governance';

/** GET /api/v1/superadmin/governance — Tamper-evident audit chain, human approval queue & full enterprise RBAC matrix. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:audit')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:audit permission.');
  }
  const [chain, auditLogs, approvals] = await Promise.all([
    verifyGovernanceAuditChain(),
    listGovernanceAudit(50),
    listApprovalRequests(50)
  ]);

  return v1Ok(
    event,
    {
      auditIntegrity: chain,
      rbacRoles: rbacMatrixSummary(),
      approvals,
      auditLogs
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

/** POST /api/v1/superadmin/governance — Approve or reject a sensitive pending ApprovalRequest. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'governance:approve')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires governance:approve permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    approvalId?: string;
    decision?: 'approved' | 'rejected';
    note?: string;
  };
  if (!body.approvalId || (body.decision !== 'approved' && body.decision !== 'rejected')) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'approvalId and decision ("approved" | "rejected") are required.');
  }

  const reviewer = event.locals.admin?.name || event.locals.admin?.id || 'super_admin';
  const updated = await decideApprovalRequest({
    approvalId: body.approvalId,
    decision: body.decision,
    reviewer,
    note: body.note
  });
  if (!updated) return v1Error(event, 404, 'APPROVAL_NOT_FOUND', `Approval "${body.approvalId}" not found.`);
  return v1Ok(event, { approval: updated }, 200, { 'cache-control': 'private, no-store' });
};
