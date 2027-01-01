<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let tenantKey = '';
  let selectedTenantId = data.tenants[0]?.tenantId ?? '';
  let loading = false;
  let error = '';
  let snapshot: {
    tenant: { tenantId: string; companyName: string; status: string; currency: string; dataResidencyRegion: string; assignedProviders: string[] };
    overview: {
      currency: string;
      totalSalesCount: number;
      grossRevenueMinor: number;
      wholesaleCostMinor: number;
      platformFeesMinor: number;
      resellerCommissionsMinor: number;
      partnerNetMarginMinor: number;
      activeCustomers: number;
      activeProducts: number;
      activeResellers: number;
      verifiedDomains: number;
      fraudAlertsCount: number;
    };
    brand: { brandName: string; primaryColor: string; secondaryColor: string; supportEmail: string } | null;
    domains: Array<{ id: string; hostname: string; role: string; status: string; sslStatus: string }>;
    products: Array<{ id: string; brandProductName: string; productType: string; retailPriceMinor: number; partnerMarginMinor: number; currency: string }>;
    resellers: Array<{ id: string; companyName: string; level: string; commissionPct: number; verificationStatus: string }>;
  } | null = null;

  let aiAgentId = data.aiAgents[0]?.id ?? 'partner_performance';
  let aiPrompt = 'Generate executive partner performance and margin brief.';
  let aiBusy = false;
  let aiResult: { findings: string[]; recommendations: string[]; approvalRequest?: { id: string } | null } | null = null;

  function authHeaders(): HeadersInit {
    return tenantKey.trim() ? { authorization: `Bearer ${tenantKey.trim()}` } : {};
  }

  async function loadDashboard() {
    loading = true;
    error = '';
    try {
      const qs = !tenantKey.trim() && selectedTenantId ? `?tenantId=${encodeURIComponent(selectedTenantId)}` : '';
      const res = await fetch(`/api/v1/enterprise/dashboard${qs}`, { headers: authHeaders() });
      const json = await res.json();
      if (!res.ok) {
        error = json?.error?.message || 'Unable to load enterprise dashboard.';
        snapshot = null;
      } else {
        snapshot = json.data;
      }
    } catch {
      error = 'Network error loading dashboard.';
    } finally {
      loading = false;
    }
  }

  async function runAi() {
    if (!aiPrompt.trim() || aiBusy) return;
    aiBusy = true;
    error = '';
    aiResult = null;
    try {
      const res = await fetch('/api/v1/enterprise/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          tenantId: !tenantKey.trim() ? selectedTenantId : undefined,
          agentId: aiAgentId,
          prompt: aiPrompt.trim()
        })
      });
      const json = await res.json();
      if (!res.ok) {
        error = json?.error?.message || 'Enterprise AI request failed.';
      } else {
        aiResult = json.data;
      }
    } catch {
      error = 'Network error running Enterprise AI.';
    } finally {
      aiBusy = false;
    }
  }

  const fmt = (minor: number, cur: string) => `${cur} ${(minor / 100).toFixed(2)}`;
</script>

<svelte:head>
  <title>Enterprise White-Label Partner Portal | Telebey</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="ent-hero">
  <div class="tb-container">
    <p class="ent-kicker">TELEBEY ENTERPRISE &amp; WHITE-LABEL ECOSYSTEM</p>
    <h1>Enterprise Partner Control Center</h1>
    <p class="ent-sub">
      Launch and operate your own multi-country telecom brand on Telebey’s multi-tenant core — isolated catalogs, custom domains, reseller networks, double-entry billing, and 9 tenant-scoped AI agents.
    </p>
  </div>
</section>

<div class="tb-container ent-body">
  <section class="panel">
    <div class="panel-head">
      <h2>Connect to Tenant Workspace</h2>
      <a class="link" href="/api/v1/openapi.json">OpenAPI 3.1</a>
    </div>
    <div class="ent-controls">
      {#if data.isSuperAdmin && data.tenants.length > 0}
        <select class="input" bind:value={selectedTenantId} aria-label="Select tenant">
          {#each data.tenants as ten (ten.tenantId)}
            <option value={ten.tenantId}>{ten.companyName} ({ten.status})</option>
          {/each}
        </select>
      {/if}
      <input
        class="input"
        type="password"
        bind:value={tenantKey}
        placeholder="Partner API Key (tbe_sbx_… or tbe_live_…)"
        aria-label="Partner API key"
      />
      <button type="button" class="btn btn--small" on:click={loadDashboard} disabled={loading}>
        {loading ? 'Loading…' : 'Open Dashboard'}
      </button>
    </div>
    {#if error}<p class="ent-err">{error}</p>{/if}
  </section>

  {#if snapshot}
    <section class="panel">
      <div class="panel-head">
        <h2>{snapshot.brand?.brandName || snapshot.tenant.companyName}</h2>
        <span class="status status--ok">{snapshot.tenant.status} · {snapshot.tenant.dataResidencyRegion}</span>
      </div>
      <div class="ent-grid">
        <div class="ent-stat"><span>Gross Revenue</span><strong>{fmt(snapshot.overview.grossRevenueMinor, snapshot.overview.currency)}</strong></div>
        <div class="ent-stat"><span>Partner Net Margin</span><strong>{fmt(snapshot.overview.partnerNetMarginMinor, snapshot.overview.currency)}</strong></div>
        <div class="ent-stat"><span>Reseller Commissions</span><strong>{fmt(snapshot.overview.resellerCommissionsMinor, snapshot.overview.currency)}</strong></div>
        <div class="ent-stat"><span>Active Customers</span><strong>{snapshot.overview.activeCustomers}</strong></div>
        <div class="ent-stat"><span>Active Products</span><strong>{snapshot.overview.activeProducts}</strong></div>
        <div class="ent-stat"><span>Verified Domains</span><strong>{snapshot.overview.verifiedDomains} / {snapshot.domains.length}</strong></div>
      </div>
    </section>

    <div class="ent-cols">
      <section class="panel">
        <div class="panel-head"><h2>White-Label Catalog ({snapshot.products.length})</h2></div>
        {#if snapshot.products.length === 0}
          <p class="fine">No tenant products published yet. Use POST /api/v1/enterprise/products.</p>
        {:else}
          <div class="rows">
            {#each snapshot.products as prod (prod.id)}
              <div class="row">
                <span><strong>{prod.brandProductName}</strong> ({prod.productType})</span>
                <span>{fmt(prod.retailPriceMinor, prod.currency)} · Margin {fmt(prod.partnerMarginMinor, prod.currency)}</span>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section class="panel">
        <div class="panel-head"><h2>Custom Domains &amp; Resellers</h2></div>
        <div class="rows">
          {#each snapshot.domains as d (d.id)}
            <div class="row">
              <span>{d.hostname} ({d.role})</span>
              <span class="status" class:status--ok={d.status === 'verified_ssl_active'}>{d.sslStatus}</span>
            </div>
          {/each}
          {#each snapshot.resellers as r (r.id)}
            <div class="row">
              <span>Reseller: {r.companyName} ({r.commissionPct}%)</span>
              <span class="status">{r.verificationStatus}</span>
            </div>
          {/each}
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>9-Agent Tenant-Isolated Enterprise AI</h2></div>
      <div class="ent-controls">
        <select class="input" bind:value={aiAgentId} aria-label="Enterprise AI agent">
          {#each data.aiAgents as a (a.id)}
            <option value={a.id}>{a.name}</option>
          {/each}
        </select>
        <input class="input" type="text" bind:value={aiPrompt} aria-label="Enterprise AI prompt" />
        <button type="button" class="btn btn--small" on:click={runAi} disabled={aiBusy}>
          {aiBusy ? 'Analyzing…' : 'Run Agent'}
        </button>
      </div>
      {#if aiResult}
        <div class="ent-ai-out">
          {#each aiResult.findings as f}<p>{f}</p>{/each}
          {#each aiResult.recommendations as r}<p class="fine">Recommendation: {r}</p>{/each}
          {#if aiResult.approvalRequest}
            <p class="fine">Human Approval Required ({aiResult.approvalRequest.id}) — zero mutations executed.</p>
          {/if}
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .ent-hero { background: var(--blue); color: var(--ink); padding-block: 2.5rem; }
  .ent-kicker { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 0.5rem; }
  .ent-hero h1 { font-size: clamp(1.9rem, 4vw, 2.8rem); }
  .ent-sub { max-width: 68ch; margin-top: 0.75rem; line-height: 1.5; }
  .ent-body { display: grid; gap: 1.25rem; padding-block: 2rem 4rem; }
  .ent-controls { display: flex; flex-wrap: wrap; gap: 0.65rem; margin-top: 0.75rem; }
  .ent-controls .input { flex: 1; min-width: 210px; }
  .ent-err { color: #b42318; margin-top: 0.6rem; font-weight: 600; }
  .ent-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.85rem; margin-top: 0.85rem; }
  .ent-stat { padding: 0.9rem; border-radius: var(--r-s); background: var(--pale); display: grid; gap: 0.25rem; }
  .ent-stat span { font-size: 0.82rem; opacity: 0.8; }
  .ent-stat strong { font-size: 1.15rem; }
  .ent-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.25rem; }
  .ent-ai-out { margin-top: 0.85rem; display: grid; gap: 0.45rem; }
</style>
