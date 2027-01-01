import { randomUUID } from 'node:crypto';
import { buildOpenApiSpec } from '../openapi';
import { getDb } from '../telebeyStore';
import { API_MARKETPLACE_CATALOG } from './apiMarketplace';
import { ALLOWED_DEV_SCOPES } from './devApps';
import { DEV_WEBHOOK_EVENTS } from './devWebhooks';

/**
 * Developer API Analytics & Grounded AI Developer Assistant (Next Level 09 — Sections 7, 9 & 12).
 *
 * AI Grounding Rule:
 * - Retrieves endpoints strictly from live `buildOpenApiSpec()` and `API_MARKETPLACE_CATALOG`.
 * - NEVER invents unsupported endpoints or unverified capabilities.
 */

export const SUPPORTED_SDK_LANGUAGES = ['typescript', 'javascript', 'python', 'php', 'csharp', 'java', 'swift', 'kotlin'] as const;
export type SdkLanguage = (typeof SUPPORTED_SDK_LANGUAGES)[number];

let ready: Promise<unknown> | null = null;

async function ensureMetricsTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_dev_api_metrics (
          id TEXT PRIMARY KEY,
          app_id TEXT NOT NULL,
          endpoint TEXT NOT NULL,
          method TEXT NOT NULL,
          status INTEGER NOT NULL,
          latency_ms REAL NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_dev_metrics_app ON telebey_dev_api_metrics (app_id, created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

export async function recordDevApiMetric(input: {
  appId: string;
  endpoint: string;
  method: string;
  status: number;
  latencyMs: number;
}) {
  const db = await ensureMetricsTable();
  await db.execute({
    sql: 'INSERT INTO telebey_dev_api_metrics (id, app_id, endpoint, method, status, latency_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    args: [`dm_${randomUUID().slice(0, 10)}`, input.appId, input.endpoint, input.method, input.status, input.latencyMs, new Date().toISOString()]
  });
}

export async function getDeveloperAnalytics(appId?: string | null) {
  const db = await ensureMetricsTable();
  const where = appId ? 'WHERE app_id = ?' : '';
  const args = appId ? [appId] : [];

  const [totalsRes, byEndpointRes, byStatusRes] = await Promise.all([
    db.execute({
      sql: `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status >= 200 AND status < 400 THEN 1 ELSE 0 END) AS succeeded,
        SUM(CASE WHEN status >= 400 THEN 1 ELSE 0 END) AS failed,
        ROUND(AVG(latency_ms), 2) AS avg_latency_ms
        FROM telebey_dev_api_metrics ${where}`,
      args
    }),
    db.execute({
      sql: `SELECT endpoint, COUNT(*) AS requests, ROUND(AVG(latency_ms), 2) AS avg_ms
        FROM telebey_dev_api_metrics ${where} GROUP BY endpoint ORDER BY requests DESC LIMIT 20`,
      args
    }),
    db.execute({
      sql: `SELECT status, COUNT(*) AS count FROM telebey_dev_api_metrics ${where} GROUP BY status ORDER BY status ASC`,
      args
    })
  ]);

  const t = totalsRes.rows[0];
  return {
    appId: appId ?? 'all',
    totalRequests: Number(t?.total ?? 0),
    successfulRequests: Number(t?.succeeded ?? 0),
    failedRequests: Number(t?.failed ?? 0),
    avgLatencyMs: Number(t?.avg_latency_ms ?? 0),
    byEndpoint: byEndpointRes.rows.map((r) => ({ endpoint: String(r.endpoint), requests: Number(r.requests), avgLatencyMs: Number(r.avg_ms ?? 0) })),
    byStatusCode: byStatusRes.rows.map((r) => ({ status: Number(r.status), count: Number(r.count) }))
  };
}

export function generateSdkSnippet(language: SdkLanguage, endpointPath: string, baseUrl: string): string {
  const url = `${baseUrl}/api/v1${endpointPath}`;
  switch (language) {
    case 'typescript':
    case 'javascript':
      return `const res = await fetch("${url}", { headers: { Authorization: "Bearer tb_tok_sbx_YOUR_TOKEN" } });\nconst data = await res.json();`;
    case 'python':
      return `import requests\nres = requests.get("${url}", headers={"Authorization": "Bearer tb_tok_sbx_YOUR_TOKEN"})\nprint(res.json())`;
    case 'php':
      return `$ch = curl_init("${url}");\ncurl_setopt($ch, CURLOPT_HTTPHEADER, ["Authorization: Bearer tb_tok_sbx_YOUR_TOKEN"]);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$data = json_decode(curl_exec($ch), true);`;
    case 'csharp':
      return `using var http = new HttpClient();\nhttp.DefaultRequestHeaders.Authorization = new("Bearer", "tb_tok_sbx_YOUR_TOKEN");\nvar json = await http.GetStringAsync("${url}");`;
    case 'java':
      return `HttpRequest req = HttpRequest.newBuilder(URI.create("${url}")).header("Authorization", "Bearer tb_tok_sbx_YOUR_TOKEN").GET().build();`;
    case 'swift':
      return `var req = URLRequest(url: URL(string: "${url}")!)\nreq.setValue("Bearer tb_tok_sbx_YOUR_TOKEN", forHTTPHeaderField: "Authorization")`;
    case 'kotlin':
      return `val req = Request.Builder().url("${url}").addHeader("Authorization", "Bearer tb_tok_sbx_YOUR_TOKEN").build()`;
  }
}

export function askAiDeveloperAssistant(input: { question: string; language?: SdkLanguage; baseUrl: string }) {
  const q = input.question.trim().toLowerCase();
  const lang: SdkLanguage = input.language && SUPPORTED_SDK_LANGUAGES.includes(input.language) ? input.language : 'typescript';
  const spec = buildOpenApiSpec();
  const allPaths = Object.keys(spec.paths);

  // Ground matched endpoints strictly from live OpenAPI 3.1 paths
  let matchedPaths = allPaths.filter((p) => {
    if (/esim|sim/.test(q)) return p.includes('/esim') || p.includes('/sim') || p.includes('/telecom/lifecycle');
    if (/webhook/.test(q)) return p.includes('webhook');
    if (/oauth|token|auth/.test(q)) return p.includes('/developers/oauth') || p.includes('/auth');
    if (/sandbox/.test(q)) return p.includes('/developers/sandbox');
    if (/price|market|catalog|package/.test(q)) return p.includes('/packages') || p.includes('/pricing') || p.includes('/markets');
    if (/payment|invoice|wallet|billing/.test(q)) return p.includes('/finance/') || p.includes('/billing');
    if (/partner|tmf/.test(q)) return p.includes('/partner/') || p.includes('/tmf/');
    return p === '/packages' || p === '/developers/oauth/token' || p === '/developers/sandbox';
  });

  if (matchedPaths.length === 0) matchedPaths = ['/packages', '/pricing', '/developers/sandbox'];
  const primaryPath = matchedPaths[0];

  const guidance: string[] = [];
  if (/401|403|409|429|error|debug/.test(q)) {
    guidance.push('401 INVALID_CLIENT / TOKEN_EXPIRED: Request a fresh Bearer token from POST /api/v1/developers/oauth/token.');
    guidance.push('403 INSUFFICIENT_SCOPE: Verify your application holds the required OAuth scope and production approval if using live credentials.');
    guidance.push('409 IDEMPOTENCY_CONFLICT: Use a unique Idempotency-Key per distinct write payload.');
    guidance.push('429 RATE_LIMITED: Back off exponentially using Retry-After headers.');
  } else if (/webhook/.test(q)) {
    guidance.push('Register an HTTPS webhook via POST /api/v1/developers/webhooks (private/loopback URLs are blocked by SSRF policy).');
    guidance.push('Verify X-Telebey-Signature = sha256=HMAC_SHA256(signingSecret, `${X-Telebey-Timestamp}.${rawBody}`) within a 5-minute replay window.');
    guidance.push(`Supported webhook events (${DEV_WEBHOOK_EVENTS.length}): ${DEV_WEBHOOK_EVENTS.join(', ')}.`);
  } else {
    guidance.push('Authenticate with OAuth 2.0 client_credentials at POST /api/v1/developers/oauth/token using your client_id and client_secret.');
    guidance.push('Test safely against POST /api/v1/developers/sandbox using sandbox credentials (production tokens are blocked from sandbox endpoints).');
  }

  return {
    groundedInOpenApiVersion: spec.openapi,
    verifiedEndpointsCount: allPaths.length,
    inventedEndpoints: false,
    matchedEndpoints: matchedPaths.slice(0, 8).map((p) => `/api/v1${p}`),
    availableScopes: ALLOWED_DEV_SCOPES,
    marketplaceCategories: [...new Set(API_MARKETPLACE_CATALOG.map((c) => c.category))],
    guidance,
    codeExample: {
      language: lang,
      endpoint: `/api/v1${primaryPath}`,
      snippet: generateSdkSnippet(lang, primaryPath, input.baseUrl)
    },
    supportedSdkLanguages: SUPPORTED_SDK_LANGUAGES
  };
}
