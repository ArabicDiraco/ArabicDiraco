/**
 * Optional upstream bridge to standalone TelebeyISP/ApiGate (NestJS :4000) and
 * TelebeyISP/isp.router-dashboard (Open5GS WebUI :9999).
 *
 * When those services are running, Telebey reports live connectivity and latency.
 * When they are offline, Telebey's built-in SQLite ApiGate + Open5GS store serves all operations seamlessly.
 */

export interface UpstreamProbe {
  url: string;
  reachable: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  mode: 'external' | 'embedded';
  error: string | null;
}

async function probe(url: string): Promise<UpstreamProbe> {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(1_200)
    });
    return {
      url,
      reachable: res.status < 500,
      statusCode: res.status,
      latencyMs: Date.now() - started,
      mode: res.status < 500 ? 'external' : 'embedded',
      error: res.status >= 500 ? `HTTP ${res.status}` : null
    };
  } catch (err) {
    return {
      url,
      reachable: false,
      statusCode: null,
      latencyMs: Date.now() - started,
      mode: 'embedded',
      error: err instanceof Error ? err.message : 'Unreachable'
    };
  }
}

export function apiGateBaseUrl(): string {
  return (process.env.APIGATE_URL || 'http://127.0.0.1:4000').trim().replace(/\/+$/, '');
}

export function routerDashboardBaseUrl(): string {
  return (process.env.OPEN5GS_WEBUI_URL || process.env.ROUTER_DASHBOARD_URL || 'http://127.0.0.1:9999')
    .trim()
    .replace(/\/+$/, '');
}

export async function probeUpstreams() {
  const apiUrl = apiGateBaseUrl();
  const routerUrl = routerDashboardBaseUrl();
  const [apigate, routerDashboard] = await Promise.all([
    probe(`${apiUrl}/health`),
    probe(routerUrl)
  ]);

  return {
    apigate: {
      ...apigate,
      docsUrl: `${apiUrl}/api/docs`,
      repo: 'https://github.com/TelebeyISP/ApiGate'
    },
    routerDashboard: {
      ...routerDashboard,
      core: 'Open5GS 5G SA/NSA',
      repo: 'https://github.com/TelebeyISP/isp.router-dashboard'
    }
  };
}
