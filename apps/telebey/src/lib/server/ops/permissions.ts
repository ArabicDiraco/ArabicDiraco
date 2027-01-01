/**
 * Autonomous Operations 3-Level Permission Model (Next Level 03 — Section 12).
 *
 * LEVEL_1_OBSERVE:          Monitor, analyze, detect, report, recommend (always permitted).
 * LEVEL_2_CONTROLLED:       Reversible, logged recovery on approved stateless/queue/cache targets.
 * LEVEL_3_HUMAN_APPROVAL:   Strictly blocked from autonomous execution; requires explicit human approval.
 */

export type OpsPermissionLevel = 'LEVEL_1_OBSERVE' | 'LEVEL_2_CONTROLLED' | 'LEVEL_3_HUMAN_APPROVAL';

export type OpsActionType =
  // Level 1 — Observe only
  | 'telemetry.read'
  | 'incident.analyze'
  | 'capacity.forecast'
  | 'report.generate'
  // Level 2 — Controlled Automation (logged & reversible)
  | 'cache.clear_temp'
  | 'queue.retry_safe_jobs'
  | 'provider.trip_circuit'
  | 'provider.probe_recovery'
  | 'service.restart_stateless'
  | 'alert.notify_admins'
  // Level 3 — Human Approval Required (NEVER executed autonomously)
  | 'database.restart'
  | 'database.migrate'
  | 'infrastructure.modify_prod'
  | 'dns.modify'
  | 'firewall.policy_change'
  | 'customer.data_modify'
  | 'payment.config_modify'
  | 'secret.rotate'
  | 'provider.contract_change'
  | 'provider.switch_live_transaction'
  | 'system.destructive_op';

export interface ActionPolicy {
  action: OpsActionType;
  level: OpsPermissionLevel;
  reversible: boolean;
  requiresHumanApproval: boolean;
  description: string;
}

export const OPS_ACTION_POLICIES: Record<OpsActionType, ActionPolicy> = {
  'telemetry.read': {
    action: 'telemetry.read',
    level: 'LEVEL_1_OBSERVE',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Read approved infrastructure metrics, health probes, and sanitized logs.'
  },
  'incident.analyze': {
    action: 'incident.analyze',
    level: 'LEVEL_1_OBSERVE',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Classify incidents, correlate anomalies, and propose root-cause hypotheses.'
  },
  'capacity.forecast': {
    action: 'capacity.forecast',
    level: 'LEVEL_1_OBSERVE',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Forecast CPU, RAM, storage, and traffic growth from historical measurements.'
  },
  'report.generate': {
    action: 'report.generate',
    level: 'LEVEL_1_OBSERVE',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Compile daily infrastructure health and incident summaries.'
  },
  'cache.clear_temp': {
    action: 'cache.clear_temp',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Clear approved temporary read caches (fastCache) to recover stale/corrupted cache entries.'
  },
  'queue.retry_safe_jobs': {
    action: 'queue.retry_safe_jobs',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Process and retry safe non-financial asynchronous jobs with backoff and dead-letter protection.'
  },
  'provider.trip_circuit': {
    action: 'provider.trip_circuit',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Isolate an unhealthy telecom provider behind its circuit breaker and queue eligible operations.'
  },
  'provider.probe_recovery': {
    action: 'provider.probe_recovery',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Probe telecom provider health endpoint and close circuit breaker once healthy.'
  },
  'service.restart_stateless': {
    action: 'service.restart_stateless',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Trigger policy-approved stateless worker reload after dependency checks pass.'
  },
  'alert.notify_admins': {
    action: 'alert.notify_admins',
    level: 'LEVEL_2_CONTROLLED',
    reversible: true,
    requiresHumanApproval: false,
    description: 'Deliver incident alerts and remediation summaries to administrators via Slack/Admin.'
  },
  'database.restart': {
    action: 'database.restart',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Restart primary database or alter pool configuration in production.'
  },
  'database.migrate': {
    action: 'database.migrate',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Apply schema migrations or modify database storage layout.'
  },
  'infrastructure.modify_prod': {
    action: 'infrastructure.modify_prod',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Modify production compute, load balancers, or IaC state.'
  },
  'dns.modify': {
    action: 'dns.modify',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Modify production DNS records or TLS certificate routing.'
  },
  'firewall.policy_change': {
    action: 'firewall.policy_change',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: true,
    requiresHumanApproval: true,
    description: 'Change global firewall rules or block traffic ranges.'
  },
  'customer.data_modify': {
    action: 'customer.data_modify',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Modify, delete, or export customer account or subscription records.'
  },
  'payment.config_modify': {
    action: 'payment.config_modify',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Change payment provider configuration, process refunds, or issue payouts.'
  },
  'secret.rotate': {
    action: 'secret.rotate',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Rotate API keys, signing secrets, or encryption keys.'
  },
  'provider.contract_change': {
    action: 'provider.contract_change',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Change active wholesale telecom provider contract or routing table.'
  },
  'provider.switch_live_transaction': {
    action: 'provider.switch_live_transaction',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Switch telecom provider during an active customer transaction (requires compatibility & state validation).'
  },
  'system.destructive_op': {
    action: 'system.destructive_op',
    level: 'LEVEL_3_HUMAN_APPROVAL',
    reversible: false,
    requiresHumanApproval: true,
    description: 'Any irreversible deletion, purge, or forced shutdown.'
  }
};

export interface PermissionEvaluation {
  allowedAutonomously: boolean;
  policy: ActionPolicy;
  reason: string;
}

/** Evaluates whether an autonomous workflow may execute an action without human approval. */
export function evaluateOpsPermission(action: OpsActionType, humanApproved = false): PermissionEvaluation {
  const policy = OPS_ACTION_POLICIES[action];
  if (!policy) {
    return {
      allowedAutonomously: false,
      policy: OPS_ACTION_POLICIES['system.destructive_op'],
      reason: `Unknown action "${String(action)}" defaults to LEVEL_3_HUMAN_APPROVAL.`
    };
  }

  if (policy.level === 'LEVEL_3_HUMAN_APPROVAL' && !humanApproved) {
    return {
      allowedAutonomously: false,
      policy,
      reason: `Action "${action}" is classified as LEVEL_3_HUMAN_APPROVAL and cannot run autonomously without explicit human approval.`
    };
  }

  return {
    allowedAutonomously: true,
    policy,
    reason:
      policy.level === 'LEVEL_1_OBSERVE'
        ? 'Permitted under LEVEL_1_OBSERVE (read-only telemetry & analysis).'
        : policy.level === 'LEVEL_2_CONTROLLED'
          ? 'Permitted under LEVEL_2_CONTROLLED (reversible, audit-logged automation).'
          : 'Permitted with explicit human approval record.'
  };
}

export function permissionModelSummary() {
  const levels: Record<OpsPermissionLevel, ActionPolicy[]> = {
    LEVEL_1_OBSERVE: [],
    LEVEL_2_CONTROLLED: [],
    LEVEL_3_HUMAN_APPROVAL: []
  };
  for (const p of Object.values(OPS_ACTION_POLICIES)) {
    levels[p.level].push(p);
  }
  return levels;
}
