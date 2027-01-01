import { siteUrl } from './authenticSession';

/** OpenAPI 3.1.0 specification for Telebey Unified Public & Mobile API (/api/v1/*). */
export function buildOpenApiSpec() {
  const serverUrl = siteUrl();
  return {
    openapi: '3.1.0',
    info: {
      title: 'Telebey Unified Telecom API',
      version: '1.0.0',
      description:
        'Centralized REST API for Telebey Website, iOS App, Android App, Telecom Providers, Billing, and Operations. All responses use a standardized envelope and X-Request-Id tracing.',
      contact: {
        name: 'Telebey Oü Engineering',
        url: 'https://telebey.com',
        email: 'telebey.isp@gmail.com'
      }
    },
    servers: [
      { url: `${serverUrl}/api/v1`, description: 'Current Telebey Core environment' },
      { url: 'https://telebey.com/api/v1', description: 'Production (AWS Singapore Primary)' }
    ],
    components: {
      securitySchemes: {
        SessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: '__Host-telebey_session',
          description: 'Rotating AUTHENTIC session cookie (Website & WebView flows).'
        },
        AdminBearer: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Signed Diraco Admin token + ADMIN_LINK_SECRET + WebAuthn/TOTP second step.'
        }
      },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key',
          in: 'header',
          required: false,
          schema: { type: 'string', minLength: 8, maxLength: 128 },
          description: 'Unique client key guaranteeing safe retries without duplicate charges or orders.'
        }
      },
      schemas: {
        ErrorEnvelope: {
          type: 'object',
          required: ['ok', 'error'],
          properties: {
            ok: { type: 'boolean', const: false },
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                requestId: { type: 'string' }
              }
            }
          }
        }
      }
    },
    paths: {
      '/health': {
        get: {
          summary: 'Liveness & readiness health check',
          tags: ['System'],
          responses: {
            '200': { description: 'Database, active eSIM provider, uptime, and telemetry summary.' }
          }
        }
      },
      '/openapi.json': {
        get: {
          summary: 'OpenAPI 3.1.0 machine-readable schema',
          tags: ['System'],
          responses: { '200': { description: 'OpenAPI JSON document.' } }
        }
      },
      '/plans': {
        get: {
          summary: 'List active eSIM and mobile packages (UAE, Saudi, GCC, Europe, Global)',
          tags: ['Catalog'],
          parameters: [
            { name: 'region', in: 'query', schema: { type: 'string', enum: ['uae', 'saudi', 'gcc', 'europe', 'global'] } }
          ],
          responses: { '200': { description: 'Standardized envelope with active plans and SPN verification status.' } }
        }
      },
      '/catalog': {
        get: {
          summary: 'Search Telebey Global Electronics & Telecom Product Catalog (approved/published products)',
          tags: ['Catalog'],
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search by name, brand, model, SKU, EAN/GTIN, or MPN' },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'brand', in: 'query', schema: { type: 'string' } },
            { name: 'country', in: 'query', schema: { type: 'string', enum: ['SA', 'AE', 'NL', 'DE', 'FR', 'ES', 'GB', 'US'] } },
            { name: 'storage', in: 'query', schema: { type: 'string' } },
            { name: 'color', in: 'query', schema: { type: 'string' } }
          ],
          responses: { '200': { description: 'Standardized envelope with verified products, GTINs, variants, and optimized media URLs.' } }
        }
      },
      '/me': {
        get: {
          summary: 'Unified customer profile, active SIMs/eSIMs, mobile devices, and recent orders',
          tags: ['Customer & Mobile'],
          security: [{ SessionCookie: [] }],
          responses: {
            '200': { description: 'Customer account snapshot synchronized across Website, iOS, and Android.' },
            '401': { description: 'Authentication required.' }
          }
        }
      },
      '/devices': {
        get: {
          summary: 'List registered iOS & Android push notification devices for the signed-in user',
          tags: ['Customer & Mobile'],
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Registered mobile devices.' }, '401': { description: 'Unauthorized.' } }
        },
        post: {
          summary: 'Register or refresh an iOS (APNs) or Android (FCM) device for push notifications',
          tags: ['Customer & Mobile'],
          security: [{ SessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['platform'],
                  properties: {
                    deviceId: { type: 'string' },
                    platform: { type: 'string', enum: ['ios', 'android'] },
                    pushProvider: { type: 'string', enum: ['apns', 'fcm', 'none'] },
                    pushToken: { type: 'string' },
                    deviceName: { type: 'string' },
                    osVersion: { type: 'string' },
                    appVersion: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: {
            '201': { description: 'Device registered or updated.' },
            '400': { description: 'Validation error.' },
            '401': { description: 'Unauthorized.' }
          }
        }
      },
      '/sims': {
        get: {
          summary: 'List the signed-in customer SIMs and eSIMs with usage and expiry',
          tags: ['Telecom'],
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Customer SIM/eSIM list.' }, '401': { description: 'Unauthorized.' } }
        }
      },
      '/orders': {
        get: {
          summary: 'List the signed-in customer orders',
          tags: ['Billing'],
          security: [{ SessionCookie: [] }],
          responses: { '200': { description: 'Customer order history.' }, '401': { description: 'Unauthorized.' } }
        },
        post: {
          summary: 'Create an idempotent customer order',
          tags: ['Billing'],
          security: [{ SessionCookie: [] }],
          parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
          responses: {
            '201': { description: 'Order created (or replayed safely when Idempotency-Key matches).' },
            '409': { description: 'Idempotency-Key reused with a different payload.' },
            '401': { description: 'Unauthorized.' }
          }
        }
      },
      '/auth': {
        get: { summary: 'Inspect active session, RBAC role, permissions, and device sessions', tags: ['Identity'], responses: { '200': { description: 'Auth session state.' } } },
        delete: { summary: 'Sign out current device or revoke other active sessions', tags: ['Identity'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Session revoked.' } } }
      },
      '/users': {
        get: { summary: 'Get authenticated user profile and registered mobile push devices', tags: ['Users'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'User profile.' } } },
        patch: { summary: 'Update user profile preferences (APN, phone, language, billing alerts)', tags: ['Users'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Updated profile.' } } }
      },
      '/accounts': {
        get: { summary: 'Customer account summary, totals, market policy, and B2B companies', tags: ['Accounts'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Account snapshot.' } } }
      },
      '/subscriptions': {
        get: { summary: 'List unified telecom subscriptions across active, pending, and expired lines', tags: ['Subscriptions'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Subscriptions list.' } } }
      },
      '/esim': {
        get: { summary: 'List customer eSIMs, QR LPA activation codes, and Dubai SPN status', tags: ['Telecom'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Customer eSIMs.' } } },
        post: { summary: 'Idempotent eSIM activation request', tags: ['Telecom'], security: [{ SessionCookie: [] }], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '200': { description: 'eSIM activation status.' } } }
      },
      '/sim': {
        get: { summary: 'List all customer SIMs and eSIMs', tags: ['Telecom'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'SIM list.' } } },
        post: { summary: 'Perform SIM action (activate, block, rename)', tags: ['Telecom'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'SIM updated.' } } }
      },
      '/numbers': {
        get: { summary: 'List assigned phone numbers (MSISDN) and voice/SMS/data capabilities', tags: ['Telecom'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Number assignments.' } } }
      },
      '/packages': {
        get: { summary: 'List active data packages and regional bundles (UAE, Saudi, GCC, Europe, Global)', tags: ['Catalog'], responses: { '200': { description: 'Packages catalog.' } } }
      },
      '/usage': {
        get: { summary: 'Retrieve live data usage and daily per-country usage history', tags: ['Usage'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Usage breakdown.' } } }
      },
      '/billing': {
        get: { summary: 'Retrieve customer or admin invoices and legal seller information', tags: ['Billing'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Billing records.' } } }
      },
      '/payments': {
        get: { summary: 'Inspect Stripe payment provider readiness (test vs live mode, zero secrets)', tags: ['Payments'], responses: { '200': { description: 'Payment configuration state.' } } }
      },
      '/providers': {
        get: { summary: 'Inspect active ITelecomProvider, capability matrix, circuit breakers, and health', tags: ['Providers'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Provider status.' }, '403': { description: 'Requires providers:read.' } } }
      },
      '/providers/webhooks/{provider}': {
        post: { summary: 'Centralized signed webhook processor (HMAC-SHA256 + 5-min replay check + dedupe + async queue)', tags: ['Webhooks'], responses: { '202': { description: 'Webhook queued.' }, '401': { description: 'Invalid signature or replay.' } } }
      },
      '/notifications': {
        get: { summary: 'List customer notifications and unread count', tags: ['Notifications'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Notifications.' } } },
        patch: { summary: 'Mark all notifications as read', tags: ['Notifications'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Marked read.' } } }
      },
      '/admin': {
        get: { summary: 'RBAC-protected operations summary (7-role matrix, async queues, webhooks, circuit breakers, audit logs)', tags: ['Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Admin snapshot.' }, '403': { description: 'Forbidden.' } } }
      },
      '/ops': {
        get: { summary: 'Autonomous Infrastructure Control Center health dashboard & daily report (?report=daily)', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Control center snapshot.' }, '403': { description: 'Forbidden.' } } }
      },
      '/ops/incidents': {
        get: { summary: 'List centralized P0–P3 operational incidents and summary', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Incidents list.' } } },
        post: { summary: 'Open a new P0–P3 incident or append resolution history update', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Incident created.' }, '200': { description: 'Incident updated.' } } }
      },
      '/ops/heal': {
        post: { summary: 'Execute permission-gated self-healing action or isolated staging fault simulation', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Action executed.' }, '409': { description: 'LEVEL_3_HUMAN_APPROVAL required.' } } }
      },
      '/ops/ai-analyze': {
        post: { summary: 'Run secret-scrubbed AI Ops anomaly detection, root cause analysis, and remediation planning', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI Ops analysis report.' } } }
      },
      '/ops/capacity': {
        get: { summary: 'Historical capacity metrics, 7d/30d growth forecasts, and scaling recommendations', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Capacity forecast.' } } }
      },
      '/ops/dr': {
        get: { summary: 'Disaster recovery readiness, verified encrypted backups, RPO/RTO compliance, and alerts', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'DR status.' } } }
      },
      '/ops/security': {
        get: { summary: 'Automated SecOps posture, tamper-evident log chain check, and anomaly signals', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'SecOps snapshot.' } } }
      },
      '/ops/providers': {
        get: { summary: 'Independent per-provider health scores, latency, circuits, and queue status', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Provider resilience snapshot.' } } },
        post: { summary: 'Evaluate telecom provider failover compatibility and active-transaction safety guard', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Failover safety evaluation.' } } }
      },
      '/ops/ai-assistant': {
        post: { summary: 'Permission-aware AI Telecom Operations Assistant (read-only + PII-masked investigation & reports)', tags: ['Autonomous Ops'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI assistant report.' } } }
      },
      '/markets': {
        get: { summary: 'List configurable global markets (SA initial launch + AE/NL/BE/EU/INTL)', tags: ['Global Platform'], responses: { '200': { description: 'Configured markets.' } } },
        post: { summary: 'Admin upsert of country currency, FX rate, VAT, languages, and preferred providers', tags: ['Global Platform'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Saved market config.' } } }
      },
      '/pricing': {
        get: { summary: 'Centralized multi-currency, tier, promo, and VAT pricing quote calculator', tags: ['Global Platform'], responses: { '200': { description: 'Pricing quote.' } } },
        post: { summary: 'Compute centralized multi-currency pricing quote across Website, iOS, Android, Admin & Partner', tags: ['Global Platform'], responses: { '200': { description: 'Pricing quote.' } } }
      },
      '/providers/orchestrate': {
        post: { summary: 'Intelligent telecom provider selection with capability compatibility & active-transaction guards', tags: ['Providers'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Ranked provider orchestration result.' } } }
      },
      '/realtime/events': {
        get: { summary: 'Real-time telecom event feed (JSON poll or SSE ?stream=1) with deduplication', tags: ['Real-Time'], security: [{ SessionCookie: [] }, { AdminBearer: [] }], responses: { '200': { description: 'Event list or SSE stream.' } } }
      },
      '/admin/partners': {
        get: { summary: 'List onboarded B2B/reseller partners and monthly API usage', tags: ['Partner API'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Partners list.' } } },
        post: { summary: 'Onboard partner and issue one-time SHA-256 hashed scoped API key (tbp_...)', tags: ['Partner API'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Partner created.' } } }
      },
      '/partner/catalog': {
        get: { summary: 'Partner product catalog with reseller tier pricing and operator coverage', tags: ['Partner API'], responses: { '200': { description: 'Partner catalog.' }, '401': { description: 'Invalid partner key.' } } }
      },
      '/partner/orders': {
        get: { summary: 'Partner order and billing history', tags: ['Partner API'], responses: { '200': { description: 'Partner orders.' } } },
        post: { summary: 'Idempotent partner eSIM provisioning order', tags: ['Partner API'], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '201': { description: 'Partner order provisioned.' } } }
      },
      '/partner/subscriptions': {
        get: { summary: 'List partner subscriptions and usage', tags: ['Partner API'], responses: { '200': { description: 'Partner subscriptions.' } } },
        post: { summary: 'Partner subscription lifecycle transition (activate, suspend, reactivate, cancel)', tags: ['Partner API'], responses: { '200': { description: 'Transition applied.' } } }
      },
      '/partner/webhooks': {
        get: { summary: 'Get partner webhook configuration and monthly quota usage', tags: ['Partner API'], responses: { '200': { description: 'Partner webhook & usage.' } } },
        post: { summary: 'Configure HTTPS-only SSRF-validated partner webhook endpoint', tags: ['Partner API'], responses: { '200': { description: 'Webhook updated.' }, '400': { description: 'Blocked by SSRF policy.' } } }
      },
      '/b2b/orgs': {
        get: { summary: 'Multi-tenant B2B organizations, team members & sub-resellers (strict tenant isolation)', tags: ['B2B Platform'], responses: { '200': { description: 'Organizations list or detail.' }, '403': { description: 'Tenant isolation violation.' } } },
        post: { summary: 'Admin B2B company registration, KYB verification, and team role assignment', tags: ['B2B Platform'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Org or member created.' } } }
      },
      '/b2b/resellers': {
        get: { summary: 'Reseller financial ledger history & CGRateS external rating adapter status', tags: ['B2B Platform'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Ledger & rating status.' } } },
        post: { summary: '4-level reseller commission preview, authorized balance ledger entries, or CGRateS/native rating', tags: ['B2B Platform'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Computed result.' } } }
      },
      '/whitelabel': {
        get: { summary: 'Public-safe custom-domain white-label storefront resolver (?domain=...) or Admin tenant list', tags: ['White-Label'], responses: { '200': { description: 'Tenant branding config.' } } },
        post: { summary: 'Admin white-label domain, branding, markup & catalog configuration', tags: ['White-Label'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Saved white-label tenant.' } } }
      },
      '/tmf/productCatalogManagement/v4/productOffering': {
        get: { summary: 'TM Forum TMF620 Product Catalog Management v4 adapter over Telebey catalog', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'ProductOffering list.' } } }
      },
      '/tmf/productOrderingManagement/v4/productOrder': {
        get: { summary: 'TM Forum TMF622 Product Ordering Management v4 partner order list', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'ProductOrder list.' } } },
        post: { summary: 'TM Forum TMF622 idempotent partner ProductOrder provisioning', tags: ['TM Forum Open APIs'], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '201': { description: 'ProductOrder provisioned.' } } }
      },
      '/tmf/productInventory/v4/product': {
        get: { summary: 'TM Forum TMF637 Product Inventory Management v4 partner inventory', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'Product inventory.' } } }
      },
      '/developer/portal': {
        get: { summary: 'Partner Developer Portal (OpenAPI, TMF standards, sandbox, SDK examples, errors & partner logs)', tags: ['Developer Portal'], responses: { '200': { description: 'Developer portal spec.' } } }
      },
      '/b2b/ai-ops': {
        post: { summary: 'AI-Powered B2B Business Operations Assistant (read-only margin, onboarding & reseller insights)', tags: ['B2B Platform'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI B2B report.' } } }
      },
      '/telecom/mvno': {
        get: { summary: 'Global MVNO multi-MNO operator registry, 2G/3G/4G/5G capabilities & core governance', tags: ['Telecom Core & MVNO'], responses: { '200': { description: 'MNO operators.' } } },
        post: { summary: 'Admin upsert of country-specific MNO operator & technology configuration', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Operator saved.' } } }
      },
      '/telecom/lifecycle': {
        get: { summary: 'List Physical SIM & GSMA eSIM RSP lifecycles', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Lifecycles.' } } },
        post: { summary: 'Provision or transition Physical SIM (swap/suspend/terminate) or eSIM RSP (EID/download/enable/delete)', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Updated lifecycle.' }, '201': { description: 'Provisioned lifecycle.' } } }
      },
      '/telecom/usage': {
        get: { summary: 'Query deduplicated real-time usage events & remaining allowance balances', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Usage records & balance.' } } },
        post: { summary: 'Ingest deduplicated usage/CDR event (prevents double-charging & triggers 80%/95%/100% alerts)', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Usage ingested.' }, '200': { description: 'Duplicate event ignored.' } } }
      },
      '/telecom/roaming': {
        get: { summary: 'List wholesale international roaming zones, partner networks & tariffs', tags: ['Telecom Core & MVNO'], responses: { '200': { description: 'Roaming zones.' } } },
        post: { summary: 'Configure per-subscription roaming controls, country blocks & daily cap', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Roaming control saved.' } } }
      },
      '/telecom/noc': {
        get: { summary: 'Telecom Network Operations Center (NOC) dashboard & carrier diagnostics', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'NOC snapshot.' } } }
      },
      '/telecom/ai-intel': {
        post: { summary: 'AI Telecom Operations Intelligence (read-only network/usage/provisioning diagnostics)', tags: ['Telecom Core & MVNO'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI network intelligence report.' } } }
      },
      '/tmf/usageManagement/v4/usage': {
        get: { summary: 'TM Forum TMF635 Usage Management v4 adapter', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'TMF635 usage records.' } } }
      },
      '/tmf/serviceInventory/v4/service': {
        get: { summary: 'TM Forum TMF638 Service Inventory Management v4 adapter', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'TMF638 service inventory.' } } }
      },
      '/tmf/serviceOrdering/v4/serviceOrder': {
        get: { summary: 'TM Forum TMF641 Service Ordering Management v4 list', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'Service orders.' } } },
        post: { summary: 'TM Forum TMF641 Service Ordering + TMF640 Service Activation v4', tags: ['TM Forum Open APIs'], responses: { '201': { description: 'Service order created.' } } }
      },
      '/tmf/usageConsumption/v4/usageConsumptionReport': {
        get: { summary: 'TM Forum TMF677 Usage Consumption Management v4 balance & bucket report', tags: ['TM Forum Open APIs'], responses: { '200': { description: 'Usage consumption report.' } } }
      },
      '/finance/payments': {
        get: { summary: 'Regional/global payment gateway catalog (Stripe, Moyasar, Tap, PayTabs, APS, Checkout, Adyen, Network Intl)', tags: ['Financial Infrastructure'], responses: { '200': { description: 'Gateways & intents.' } } },
        post: { summary: 'PCI SAQ-A guarded, idempotent payment orchestration (initiate, authorize, capture, fail, cancel, refund, partial refund)', tags: ['Financial Infrastructure'], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '201': { description: 'Payment initiated.' }, '400': { description: 'PCI raw card rejection or validation error.' } } }
      },
      '/finance/wallet': {
        get: { summary: 'Closed-loop prepaid customer service balance & double-entry statement', tags: ['Financial Infrastructure'], security: [{ SessionCookie: [] }, { AdminBearer: [] }], responses: { '200': { description: 'Wallet statement.' } } },
        post: { summary: 'Authorized double-entry wallet funding, payment deduction, or refund credit', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Wallet funded.' }, '200': { description: 'Wallet updated.' } } }
      },
      '/finance/ledger': {
        get: { summary: 'Immutable double-entry ledger journals & global multi-currency trial balance', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Trial balance & journals.' } } },
        post: { summary: 'Post balanced double-entry journal (rejects debits !== credits)', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Journal posted.' }, '400': { description: 'Unbalanced journal rejected.' } } }
      },
      '/finance/usage-billing': {
        get: { summary: 'List traceable telecom usage billing charges', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Usage charges.' } } },
        post: { summary: 'Rate & bill authoritative deduplicated usage events into double-entry ledger (zero double-charging)', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Usage billed.' } } }
      },
      '/finance/invoices': {
        get: { summary: 'Sequential invoices/credit notes (Finance) or public FX conversion (?convert=...&from=...&to=...)', tags: ['Financial Infrastructure'], responses: { '200': { description: 'Invoices or FX conversion.' } } },
        post: { summary: 'Issue sequential customer/business/reseller invoice or credit note with automatic GL & VAT posting', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Invoice issued.' } } }
      },
      '/finance/reconciliation': {
        get: { summary: 'Automated settlement & double-entry reconciliation report (zero auto-adjustment)', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Reconciliation report.' } } }
      },
      '/finance/ai-intel': {
        post: { summary: 'Read-only AI Financial Intelligence (blocks transfers, refunds, balance edits, credit approvals & settlements)', tags: ['Financial Infrastructure'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI financial report.' } } }
      },
      '/superadmin/overview': {
        get: { summary: 'Unified 18-section Super Admin Executive Dashboard (confirmed/pending/estimated financials + ?export=csv)', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Super Admin overview.' } } }
      },
      '/superadmin/customers': {
        get: { summary: 'RBAC-protected Customer Management Center with mandatory audit logging', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Customer directory.' } } }
      },
      '/superadmin/ai-command': {
        get: { summary: 'List all 8 specialized Super Admin AI agents, tool scopes, usage metrics & activity logs', tags: ['Super Admin AI'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI agents & logs.' } } },
        post: { summary: 'Natural-language AI Command Interface (separates observations, recommendations, completed actions & human approval requests)', tags: ['Super Admin AI'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI command result.' }, '403': { description: 'AI privilege escalation blocked.' } } }
      },
      '/superadmin/notifications': {
        get: { summary: 'Centralized Super Admin Notification Center', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Admin notifications.' } } },
        post: { summary: 'Publish priority-routed admin alert or acknowledge notification', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Notification created.' }, '200': { description: 'Notification acknowledged.' } } }
      },
      '/superadmin/governance': {
        get: { summary: 'Tamper-evident hash-chained audit trail, enterprise RBAC matrix & pending approval queue', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Governance snapshot.' } } },
        post: { summary: 'Approve or reject a sensitive pending approval request with audit trail', tags: ['Super Admin'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Approval decision recorded.' } } }
      },
      '/developers/apps': {
        get: { summary: 'List developer applications (development, sandbox, production) reusing Telebey identity', tags: ['Developer Ecosystem'], security: [{ SessionCookie: [] }, { AdminBearer: [] }], responses: { '200': { description: 'Developer applications.' } } },
        post: { summary: 'Register app, rotate client_secret, revoke app, or Admin-approve production access', tags: ['Developer Ecosystem'], security: [{ SessionCookie: [] }, { AdminBearer: [] }], responses: { '201': { description: 'Application created.' }, '200': { description: 'Application updated.' } } }
      },
      '/developers/oauth/token': {
        post: { summary: 'OAuth 2.0 client_credentials endpoint issuing scoped Bearer access tokens (tb_tok_...)', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Scoped access token.' }, '401': { description: 'Invalid client.' } } }
      },
      '/developers/sandbox': {
        get: { summary: 'List isolated developer sandbox simulation records (sandbox tokens only)', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Sandbox records.' }, '403': { description: 'Production token blocked.' } } },
        post: { summary: 'Run isolated sandbox simulations (eSIM, SIM, mock payment, webhook, deterministic error)', tags: ['Developer Ecosystem'], responses: { '201': { description: 'Simulation recorded.' } } }
      },
      '/developers/marketplace': {
        get: { summary: '5-category API Catalogue & Commercial Marketplace (CUSTOMER, PRODUCT, TELECOM, FINANCIAL, PARTNER)', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Marketplace catalog.' } } },
        post: { summary: 'Subscribe developer app to marketplace API product (requires explicit agreement for paid models)', tags: ['Developer Ecosystem'], security: [{ SessionCookie: [] }, { AdminBearer: [] }], responses: { '201': { description: 'Subscribed.' } } }
      },
      '/developers/webhooks': {
        get: { summary: 'List developer webhook subscriptions (11 event types) and delivery/retry logs', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Webhooks & logs.' } } },
        post: { summary: 'Register HTTPS SSRF-validated webhook, rotate signing secret, or send/replay signed event', tags: ['Developer Ecosystem'], responses: { '201': { description: 'Webhook registered.' }, '200': { description: 'Webhook updated or delivered.' } } }
      },
      '/developers/analytics': {
        get: { summary: 'Real-time developer API request, status code & response latency analytics', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Analytics.' } } }
      },
      '/developers/ai-assistant': {
        post: { summary: 'Grounded AI Developer Assistant backed strictly by live OpenAPI 3.1 with 8-language SDK snippets', tags: ['Developer Ecosystem'], responses: { '200': { description: 'Grounded developer response.' } } }
      },
      '/ai/agents': {
        get: { summary: 'List all 10 specialized Telebey company AI agents, permission scopes & model routing profiles', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Registered company agents.' } } },
        post: { summary: 'Admin live activate/deactivate an AI agent or switch its model complexity tier', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Agent configuration updated.' } } }
      },
      '/ai/orchestrate': {
        post: { summary: 'Execute structured multi-agent workflow with hop/loop guard, anti-escalation & Level 3 human approval', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Multi-agent workflow result.' }, '400': { description: 'Loop or max-hop guard triggered.' }, '403': { description: 'AI privilege escalation blocked.' }, '409': { description: 'Agent deactivated by Admin.' } } }
      },
      '/ai/knowledge': {
        get: { summary: 'Permission-filtered, tenant-isolated knowledge search (public vs internal_admin vs tenant:<orgId>)', tags: ['Multi-Agent AI Operations'], responses: { '200': { description: 'Scoped knowledge search results.' } } },
        post: { summary: 'Ingest approved knowledge document with explicit tenantScope and retention policy', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Knowledge document indexed.' } } }
      },
      '/ai/workflows': {
        get: { summary: 'List Temporal-compatible durable business workflow runs & step checkpoints', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Durable workflow runs.' } } },
        post: { summary: 'Execute idempotent durable business workflow (pauses at human approval gate for sensitive flows)', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '201': { description: 'Workflow executed or paused awaiting approval.' }, '200': { description: 'Idempotent replay of existing run.' } } }
      },
      '/ai/observability': {
        get: { summary: 'Langfuse-compatible AI execution traces, token/USD cost telemetry, latency, approval rates & model router health', tags: ['Multi-Agent AI Operations'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'AI observability snapshot.' } } }
      },
      '/customer/superapp': {
        get: { summary: 'Unified 12-section Customer Super App snapshot for Web, iOS & Android (identity, lines, confirmed usage, billing, support, loyalty)', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Customer Super App snapshot.' }, '401': { description: 'Sign in required.' } } }
      },
      '/customer/products': {
        get: { summary: 'Global Data & Roaming Product Discovery across 8 telecom categories with localized pricing, VAT, local payment methods & comparison', tags: ['Customer Super App'], responses: { '200': { description: 'Provider-backed telecom product catalog.' } } }
      },
      '/customer/esim-journey': {
        get: { summary: '10-step eSIM customer workflow with iOS 17.4+ Universal Link, Android EuiccManager LPA & provider-confirmed activation guard', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'eSIM journey state.' } } }
      },
      '/customer/ai-assistant': {
        post: { summary: 'Customer-isolated AI Assistant (blocks cross-customer access & requires explicit confirmation before financial actions)', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Grounded assistant reply.' }, '403': { description: 'Cross-customer access blocked.' } } }
      },
      '/customer/notifications': {
        get: { summary: 'Customer notification preferences (9 categories; mandatory security/payment alerts) & deduplicated alert log', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Preferences and history.' } } },
        post: { summary: 'Update non-essential notification preferences or dispatch deduplicated customer alert', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Updated or deduplicated.' }, '201': { description: 'Alert dispatched.' } } }
      },
      '/customer/loyalty': {
        get: { summary: 'Customer loyalty tier, referral code, history & non-monetary regulatory notice', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '200': { description: 'Loyalty profile.' } } },
        post: { summary: 'Claim a member referral code with self-referral, duplicate & monthly velocity anti-abuse guards', tags: ['Customer Super App'], security: [{ SessionCookie: [] }], responses: { '201': { description: 'Referral recorded as pending_verification.' }, '400': { description: 'Self-referral or invalid code.' }, '409': { description: 'Duplicate referral blocked.' } } }
      },
      '/enterprise/tenants': {
        get: { summary: 'Central Super Admin list of all multi-tenant white-label enterprise partners', tags: ['Enterprise White-Label'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Enterprise tenants.' } } },
        post: { summary: 'Super Admin create tenant, approve/suspend/update fees, or issue SHA-256 scoped tenant API key (tbe_...)', tags: ['Enterprise White-Label'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Tenant or key created.' }, '200': { description: 'Tenant governance updated.' } } }
      },
      '/enterprise/brands': {
        get: { summary: 'Resolve public white-label storefront by ?domain= OR inspect tenant brand & DNS verification status', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Brand & domains.' }, '404': { description: 'Brand domain not found.' } } },
        post: { summary: 'Configure white-label brand (logo, colors, mobile app metadata), register domain/subdomain, or verify DNS TXT ownership', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Brand updated or domain verified.' }, '201': { description: 'Domain registered.' }, '403': { description: 'Cross-tenant access blocked.' } } }
      },
      '/enterprise/products': {
        get: { summary: 'List tenant-isolated white-label telecom product catalog', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Tenant products.' } } },
        post: { summary: 'Create branded white-label telecom product with wholesale floor guard & partner/reseller margins', tags: ['Enterprise White-Label'], responses: { '201': { description: 'Product created.' }, '400': { description: 'Below wholesale price or invalid plan.' } } }
      },
      '/enterprise/resellers': {
        get: { summary: 'List child resellers belonging strictly to the authenticated enterprise tenant', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Tenant resellers.' } } },
        post: { summary: 'Onboard a child reseller under the enterprise tenant hierarchy', tags: ['Enterprise White-Label'], responses: { '201': { description: 'Reseller created.' } } }
      },
      '/enterprise/customers': {
        get: { summary: 'List tenant-isolated customers & auditable double-entry sales', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Customers & sales.' } } },
        post: { summary: 'Register tenant customer OR record auditable double-entry white-label sale with platform fee & reseller commission', tags: ['Enterprise White-Label'], responses: { '201': { description: 'Customer or sale recorded.' }, '403': { description: 'Cross-tenant access blocked.' } } }
      },
      '/enterprise/dashboard': {
        get: { summary: '16-section Enterprise Partner Dashboard snapshot strictly isolated to one tenant', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Enterprise dashboard snapshot.' }, '403': { description: 'Cross-tenant access blocked.' } } }
      },
      '/enterprise/ai': {
        get: { summary: 'List all 9 specialized tenant-isolated Enterprise White-Label AI agents', tags: ['Enterprise White-Label'], responses: { '200': { description: 'Enterprise AI agents.' } } },
        post: { summary: 'Execute a tenant-isolated Enterprise AI agent with anti-escalation & human approval gate', tags: ['Enterprise White-Label'], responses: { '200': { description: 'AI agent report.' }, '403': { description: 'Cross-tenant or privilege escalation blocked.' } } }
      },
      '/marketplace/suppliers': {
        get: { summary: 'List verified wholesale telecom suppliers (buyers) or all suppliers including pending KYB (Super Admin)', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Marketplace suppliers.' } } },
        post: { summary: 'Onboard telecom supplier (pending_verification), Super Admin approve/suspend, or issue SHA-256 tbsup_ API key', tags: ['Wholesale Exchange'], responses: { '201': { description: 'Supplier registered or key issued.' }, '200': { description: 'Supplier reviewed.' }, '403': { description: 'Unverified supplier blocked.' } } }
      },
      '/marketplace/products': {
        get: { summary: 'Search verified 5-category wholesale telecom offers (hides confidential supplier costs from buyers) or inspect price history', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Verified wholesale products.' } } },
        post: { summary: 'Verified Supplier (tbsup_...) publishes standardized telecom product or versions wholesale pricing with audit trail', tags: ['Wholesale Exchange'], responses: { '201': { description: 'Product published.' }, '200': { description: 'Price version updated.' }, '403': { description: 'Unverified supplier blocked.' } } }
      },
      '/marketplace/quotes': {
        post: { summary: 'Central wholesale quotation engine (MOQ, volume tiers, FX conversion & negative-margin protection)', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Wholesale quote.' }, '400': { description: 'Negative margin or MOQ violation.' } } }
      },
      '/marketplace/routing': {
        post: { summary: 'Smart Provider Routing across 6 policies (lowest_cost, best_quality, preferred_supplier, geographic_priority, failover, contract_priority)', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Ranked primary & failover routing.' } } }
      },
      '/marketplace/orders': {
        get: { summary: 'List wholesale orders scoped to authenticated Buyer, Supplier, or Super Admin', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Marketplace orders.' } } },
        post: { summary: 'Place idempotent bulk wholesale order (starts pending) OR confirm verified double-entry settlement', tags: ['Wholesale Exchange'], parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], responses: { '201': { description: 'Order placed (pending payment).' }, '200': { description: 'Idempotent replay or settlement posted.' } } }
      },
      '/marketplace/analytics': {
        get: { summary: 'Wholesale Exchange analytics (Super Admin, Buyer, or Supplier scope) separating settled vs pending volume', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Marketplace analytics.' } } }
      },
      '/marketplace/ai': {
        get: { summary: 'List all 9 specialized Wholesale Marketplace AI Intelligence agents', tags: ['Wholesale Exchange'], responses: { '200': { description: 'Marketplace AI agents.' } } },
        post: { summary: 'Run Marketplace AI agent with explicit dataSources, confidence & human approval guard', tags: ['Wholesale Exchange'], responses: { '200': { description: 'AI intelligence report.' }, '403': { description: 'Privilege escalation blocked.' } } }
      },
      '/netintel/telemetry': {
        get: { summary: 'List normalized telecom telemetry samples with provenance (directly_measured, provider_reported, estimated)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Telemetry samples.' } } },
        post: { summary: 'Ingest deduplicated, secret-scrubbed network telemetry sample', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Sample stored.' }, '200': { description: 'Deduplicated replay.' } } }
      },
      '/netintel/scores': {
        get: { summary: 'Auditable provider quality scores with explicit weighted methodology & provenance counts (zero fabricated data)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Provider quality scores.' } } }
      },
      '/netintel/map': {
        get: { summary: 'Interactive Global Network Map (countries, operators, roaming zones, active incidents, commercial-coverage disclaimer)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Global network map.' } } }
      },
      '/netintel/incidents': {
        get: { summary: 'List telecom network incidents across 10 categories or generate post-incident report (?reportFor=<id>)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Network incidents or report.' } } },
        post: { summary: 'Create or update a telecom network incident with timeline, root cause & resolution', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '201': { description: 'Incident opened.' }, '200': { description: 'Incident updated.' } } }
      },
      '/netintel/predictive': {
        get: { summary: 'Verified Roaming Intelligence & Predictive Network Monitor (distinguishes confirmed_incident, detected_anomaly, forecast, ai_recommendation)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Roaming & predictive monitor.' } } }
      },
      '/netintel/ai': {
        get: { summary: 'List 9 AI Network Control agents & 4-Level AI Approval Framework (L1–L4)', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Network AI agents.' } } },
        post: { summary: 'Execute AI Network Control agent citing supporting measurements & creating APR-... approval for LEVEL_4_RESTRICTED actions', tags: ['Network Intelligence'], security: [{ AdminBearer: [] }], responses: { '200': { description: 'Network AI analysis.' }, '403': { description: 'Privilege escalation blocked.' } } }
      },
      '/metrics': {
        get: {
          summary: 'Prometheus text metrics exposition (Admin / Scrape token only)',
          tags: ['Observability'],
          security: [{ AdminBearer: [] }],
          responses: {
            '200': { description: 'Prometheus 0.0.4 metrics text.' },
            '401': { description: 'Admin or metrics scrape token required.' }
          }
        }
      }
    }
  };
}
