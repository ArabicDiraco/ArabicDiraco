import type { PageServerLoad } from './$types';
import { canLocals } from '$lib/server/core/rbac';
import { ENTERPRISE_AI_AGENTS } from '$lib/server/enterprise/enterpriseAiAgents';
import { listEnterpriseTenants } from '$lib/server/enterprise/tenantCore';

export const load: PageServerLoad = async ({ locals }) => {
  const isSuperAdmin = canLocals(locals, 'system:config') || canLocals(locals, 'customers:read_all');
  const tenants = isSuperAdmin ? await listEnterpriseTenants() : [];

  return {
    isSuperAdmin,
    tenants,
    aiAgents: ENTERPRISE_AI_AGENTS
  };
};
