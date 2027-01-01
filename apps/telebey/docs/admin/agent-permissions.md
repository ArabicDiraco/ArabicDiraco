# AI Agent Permissions & Anti-Escalation Governance

Every AI agent registered in `AI_COMMAND_AGENTS` is bound by strict technical invariants:
- `canMutateProduction: false`
- `canSelfEscalatePermissions: false`
- `requiresHumanApprovalForWrites: true`
- `unrestrictedDbAccess: false` and `shellAccess: false`

## Technical Enforcement
1. **Anti-Privilege-Escalation Guard:** `assertNotAiPrivilegeEscalation()` throws `403 AI_PRIVILEGE_ESCALATION_BLOCKED` whenever any AI command attempts to modify roles, grant permissions, or escalate to `SUPER_ADMIN`.
2. **Automatic Approval Interception:** Sensitive commands (`refund`, `transfer`, `delete`, `rotate secret`, `approve company`, `change firewall`, `restart database`, `modify dns`, `payout`) NEVER execute autonomously; they create a pending `ApprovalRequest` (`APR-...`) in `telebey_approval_requests` and notify human administrators.
3. **Complete Telemetry:** Every agent invocation is logged to both `telebey_ai_agent_logs` (usage & latency) and the tamper-evident `telebey_governance_audit` chain.
