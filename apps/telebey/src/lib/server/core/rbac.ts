/**
 * Centralized Enterprise RBAC & Permission-Based Access Control (Stages D & Next Level 08).
 * Preserves 100% backward compatibility with existing AUTHENTIC, Diraco Admin, and 7-role RBAC
 * while adding enterprise Super Admin roles and AI anti-privilege-escalation guardrails.
 */

export type TelebeyRole =
  | 'SUPER_ADMIN'
  | 'PLATFORM_ADMIN'
  | 'ADMIN'
  | 'TELECOM_ADMIN'
  | 'TECHNICAL_ADMIN'
  | 'FINANCE_ADMIN'
  | 'SECURITY_ADMIN'
  | 'CUSTOMER_SUPPORT'
  | 'TELECOM_OPERATOR'
  | 'BUSINESS_ANALYST'
  | 'READ_ONLY_ADMIN'
  | 'CUSTOMER';

export type Permission =
  | 'account:read_own'
  | 'account:write_own'
  | 'subscription:read_own'
  | 'subscription:manage_own'
  | 'esim:read_own'
  | 'esim:activate_own'
  | 'billing:read_own'
  | 'payment:create_own'
  | 'support:create_own'
  | 'customers:read_all'
  | 'customers:manage'
  | 'providers:read'
  | 'providers:manage'
  | 'telecom:provision'
  | 'telecom:suspend'
  | 'billing:read_all'
  | 'finance:approve'
  | 'finance:refund'
  | 'support:manage'
  | 'system:metrics'
  | 'system:audit'
  | 'system:config'
  | 'webhooks:manage'
  | 'roles:manage'
  | 'ai:command'
  | 'ai:agents_read'
  | 'notifications:manage'
  | 'reports:export'
  | 'governance:approve';

const ROLE_PERMISSIONS: Record<TelebeyRole, readonly Permission[]> = {
  CUSTOMER: [
    'account:read_own',
    'account:write_own',
    'subscription:read_own',
    'subscription:manage_own',
    'esim:read_own',
    'esim:activate_own',
    'billing:read_own',
    'payment:create_own',
    'support:create_own'
  ],
  READ_ONLY_ADMIN: ['customers:read_all', 'providers:read', 'billing:read_all', 'system:metrics', 'system:audit', 'ai:agents_read'],
  BUSINESS_ANALYST: ['customers:read_all', 'providers:read', 'billing:read_all', 'system:metrics', 'ai:agents_read', 'ai:command', 'reports:export'],
  CUSTOMER_SUPPORT: ['customers:read_all', 'support:manage', 'billing:read_all', 'providers:read', 'ai:agents_read', 'ai:command'],
  TELECOM_OPERATOR: [
    'customers:read_all',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'webhooks:manage',
    'system:metrics',
    'ai:agents_read',
    'ai:command'
  ],
  TELECOM_ADMIN: [
    'customers:read_all',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'webhooks:manage',
    'system:metrics',
    'system:audit',
    'ai:agents_read',
    'ai:command',
    'notifications:manage',
    'reports:export'
  ],
  FINANCE_ADMIN: [
    'customers:read_all',
    'billing:read_all',
    'finance:approve',
    'finance:refund',
    'system:audit',
    'ai:agents_read',
    'ai:command',
    'reports:export',
    'governance:approve'
  ],
  SECURITY_ADMIN: [
    'customers:read_all',
    'providers:read',
    'system:metrics',
    'system:audit',
    'webhooks:manage',
    'ai:agents_read',
    'ai:command',
    'notifications:manage',
    'governance:approve'
  ],
  TECHNICAL_ADMIN: [
    'customers:read_all',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'webhooks:manage',
    'system:metrics',
    'system:audit',
    'system:config',
    'ai:agents_read',
    'ai:command',
    'notifications:manage'
  ],
  PLATFORM_ADMIN: [
    'customers:read_all',
    'customers:manage',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'billing:read_all',
    'support:manage',
    'webhooks:manage',
    'system:metrics',
    'system:audit',
    'system:config',
    'ai:agents_read',
    'ai:command',
    'notifications:manage',
    'reports:export',
    'governance:approve'
  ],
  ADMIN: [
    'customers:read_all',
    'customers:manage',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'billing:read_all',
    'finance:approve',
    'finance:refund',
    'support:manage',
    'webhooks:manage',
    'system:metrics',
    'system:audit',
    'system:config',
    'ai:agents_read',
    'ai:command',
    'notifications:manage',
    'reports:export',
    'governance:approve'
  ],
  SUPER_ADMIN: [
    'account:read_own',
    'account:write_own',
    'subscription:read_own',
    'subscription:manage_own',
    'esim:read_own',
    'esim:activate_own',
    'billing:read_own',
    'payment:create_own',
    'support:create_own',
    'customers:read_all',
    'customers:manage',
    'providers:read',
    'providers:manage',
    'telecom:provision',
    'telecom:suspend',
    'billing:read_all',
    'finance:approve',
    'finance:refund',
    'support:manage',
    'webhooks:manage',
    'system:metrics',
    'system:audit',
    'system:config',
    'roles:manage',
    'ai:agents_read',
    'ai:command',
    'notifications:manage',
    'reports:export',
    'governance:approve'
  ]
};

export const ALL_ROLES = Object.keys(ROLE_PERMISSIONS) as TelebeyRole[];

/** Maps legacy Diraco / Telebey role strings to canonical enterprise RBAC roles. */
export function normalizeRole(raw?: string | null): TelebeyRole {
  const clean = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (clean === 'SUPERADMIN' || clean === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (clean === 'PLATFORM_ADMIN') return 'PLATFORM_ADMIN';
  if (clean === 'ADMIN') return 'ADMIN';
  if (clean === 'TELECOM_ADMIN') return 'TELECOM_ADMIN';
  if (clean === 'TECHNICAL_ADMIN' || clean === 'TECH_ADMIN' || clean === 'DEVOPS') return 'TECHNICAL_ADMIN';
  if (clean === 'FINANCE_ADMIN' || clean === 'FINANCE') return 'FINANCE_ADMIN';
  if (clean === 'SECURITY_ADMIN' || clean === 'SECOPS') return 'SECURITY_ADMIN';
  if (clean === 'CUSTOMER_SUPPORT' || clean === 'SUPPORT' || clean === 'MODERATOR') return 'CUSTOMER_SUPPORT';
  if (clean === 'TELECOM_OPERATOR' || clean === 'NETWORK' || clean === 'OPERATOR') return 'TELECOM_OPERATOR';
  if (clean === 'BUSINESS_ANALYST' || clean === 'ANALYST') return 'BUSINESS_ANALYST';
  if (clean === 'READ_ONLY_ADMIN' || clean === 'AUDITOR') return 'READ_ONLY_ADMIN';
  return 'CUSTOMER';
}

export function permissionsForRole(role: TelebeyRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS.CUSTOMER;
}

export function hasPermission(role: TelebeyRole, permission: Permission): boolean {
  return permissionsForRole(role).includes(permission);
}

/** Resolves the effective RBAC role for an incoming SvelteKit request. */
export function roleOfLocals(locals: App.Locals): TelebeyRole | null {
  if (locals.admin) return normalizeRole(locals.admin.role);
  if (locals.user) return 'CUSTOMER';
  return null;
}

export function canLocals(locals: App.Locals, permission: Permission): boolean {
  const role = roleOfLocals(locals);
  return role !== null && hasPermission(role, permission);
}

/** Hard security invariant: AI agents can NEVER grant themselves or others additional permissions. */
export function assertNotAiPrivilegeEscalation(actorType: 'human_admin' | 'ai_agent' | 'system', targetAction: string): void {
  if (actorType === 'ai_agent' && /role|permission|grant|escalat|super_admin/i.test(targetAction)) {
    throw new Error('AI_PRIVILEGE_ESCALATION_BLOCKED: AI agents are strictly forbidden from modifying roles or permissions.');
  }
}

export function rbacMatrixSummary() {
  return ALL_ROLES.map((role) => ({
    role,
    permissions: [...ROLE_PERMISSIONS[role]]
  }));
}
