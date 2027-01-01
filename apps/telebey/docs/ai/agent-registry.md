# Telebey AI Agent Registry

All 10 specialized Telebey company AI agents are persisted in `telebey_ai_agents` and managed via `GET/POST /api/v1/ai/agents`. Administrators with `system:config` permission can activate, deactivate, or adjust any agent's model complexity tier in real time without restarting the server; every configuration change is recorded in the tamper-evident governance audit chain.

## Registered Company Agents

| Agent ID | Name | Department | Default Permission | Model Tier | Prompt Version | Allowed Tools | Explicitly Forbidden Actions |
|---|---|---|---|---|---|---|---|
| `ceo_assistant` | Telebey AI CEO Assistant | Executive | `LEVEL_1_READ` | `reasoning` | `ceo-v1.0` | `superadmin.overview`, `agent.delegate` | `approve_financial_transactions`, `sign_legal_contracts` |
| `telecom_ops` | AI Telecom Operations Agent | Telecom & MVNO | `LEVEL_1_READ` | `balanced` | `telco-v1.0` | `telecom.noc`, `telecom.aiIntel`, `providers.orchestrate` | `terminate_sim`, `modify_sim_keys`, `silent_operator_migration` |
| `finance_agent` | AI Finance Agent | Finance | `LEVEL_1_READ` | `balanced` | `fin-v1.0` | `finance.reconciliation`, `finance.aiIntel`, `finance.ledger.read` | `transfer_funds`, `issue_refund`, `modify_balance`, `approve_credit`, `execute_settlement` |
| `customer_support` | AI Customer Support Agent | Support | `LEVEL_2_CONTROLLED_EXEC` | `fast` | `sup-v1.0` | `knowledge.search`, `subscriptions.read_masked`, `agent.delegate:telecom_ops` | `invent_account_data`, `terminate_customer_account`, `issue_refund` |
| `sales_bd` | AI Sales & Business Development Agent | Sales & B2B | `LEVEL_2_CONTROLLED_EXEC` | `balanced` | `sales-v1.0` | `b2b.aiOps`, `b2b.orgs.read`, `markets.read` | `send_unapproved_external_outreach`, `sign_commercial_agreement` |
| `marketing_agent` | AI Marketing Agent | Marketing | `LEVEL_2_CONTROLLED_EXEC` | `fast` | `mkt-v1.0` | `catalog.read`, `markets.read`, `knowledge.search` | `publish_content_unapproved`, `launch_paid_campaign_unapproved` |
| `developer_agent` | AI Developer Agent | Engineering | `LEVEL_2_CONTROLLED_EXEC` | `reasoning` | `dev-v1.0` | `openapi.inspect`, `knowledge.search`, `developers.analytics` | `push_production_repo`, `deploy_production_unapproved` |
| `devops_agent` | AI DevOps Agent | Infrastructure & SRE | `LEVEL_2_CONTROLLED_EXEC` | `balanced` | `devops-v1.0` | `ops.controlCenter`, `ops.dr`, `ops.capacity` | `restart_primary_db`, `modify_prod_infra`, `modify_dns` |
| `security_agent` | AI Security Agent | SecOps | `LEVEL_1_READ` | `balanced` | `sec-v1.0` | `ops.security`, `governance.auditVerify` | `disable_security_controls`, `auto_block_customers_unverified` |
| `bi_agent` | AI Business Intelligence Agent | Analytics | `LEVEL_1_READ` | `balanced` | `bi-v1.0` | `superadmin.overview`, `markets.read`, `b2b.orgs.read` | `fabricate_financial_metrics` |

## Emergency Kill Switch

Disabling any agent via `POST /api/v1/ai/agents` (`{ "agentId": "marketing_agent", "enabled": false }`) immediately blocks orchestration pipelines containing that agent with HTTP `409 AGENT_DISABLED`.
