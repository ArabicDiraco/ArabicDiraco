<script lang="ts">
  import { onMount } from 'svelte';

  const SECTIONS = [
    { id: 'business_overview', label: 'Business Overview' },
    { id: 'customers', label: 'Customers' },
    { id: 'telecom_providers', label: 'Telecom Providers' },
    { id: 'subscriptions', label: 'Subscriptions' },
    { id: 'sim_and_esim', label: 'SIM & eSIM' },
    { id: 'products', label: 'Products & Pricing' },
    { id: 'payments', label: 'Financial Control' },
    { id: 'resellers', label: 'Resellers & B2B' },
    { id: 'server_infrastructure', label: 'Infrastructure NOC' },
    { id: 'security', label: 'Security & Audit' },
    { id: 'ai_operations', label: 'AI Command Center' }
  ];

  const QUICK_COMMANDS = [
    'Show all providers experiencing connectivity issues.',
    'Find subscriptions with failed eSIM provisioning.',
    'Generate a monthly revenue report for Saudi Arabia.',
    'Analyze API errors during the last 24 hours.',
    'Show resellers with the highest sales.',
    'Investigate unusual telecom usage.'
  ];

  let dark = false;
  let activeSection = 'business_overview';
  let countryFilter = '';
  let currencyFilter = 'SAR';
  let searchQuery = '';
  let loading = true;
  let errorMsg = '';
  let overview: Record<string, any> | null = null;
  let catalogItems: any[] = [];
  let catalogMeta = { count: 0, categoriesCount: 43 };
  let agents: any[] = [];
  let commandText = '';
  let selectedAgent = '';
  let commandResult: Record<string, any> | null = null;
  let runningCommand = false;

  async function loadDashboard() {
    loading = true;
    errorMsg = '';
    try {
      const qs = new URLSearchParams();
      if (countryFilter) qs.set('country', countryFilter);
      if (currencyFilter) qs.set('currency', currencyFilter);
      const [ovRes, agRes, catRes] = await Promise.all([
        fetch(`/api/v1/superadmin/overview?${qs.toString()}`),
        fetch('/api/v1/superadmin/ai-command'),
        fetch('/api/v1/catalog?includePending=1')
      ]);
      if (catRes.ok) {
        const catJson = await catRes.json();
        if (catJson.ok && catJson.data) {
          catalogItems = catJson.data.items || [];
          catalogMeta = { count: catJson.data.count || 0, categoriesCount: catJson.data.categoriesCount || 43 };
        }
      }
      if (ovRes.status === 401 || ovRes.status === 403) {
        errorMsg = 'Sign in with an authorized Telebey Admin session to access live Super Admin telemetry.';
        overview = null;
        return;
      }
      const ovJson = await ovRes.json();
      if (ovJson.ok) overview = ovJson.data;
      if (agRes.ok) {
        const agJson = await agRes.json();
        if (agJson.ok) agents = agJson.data.agents ?? [];
      }
    } catch {
      errorMsg = 'Could not reach Super Admin API.';
    } finally {
      loading = false;
    }
  }

  async function runCommand(cmd?: string) {
    const text = (cmd ?? commandText).trim();
    if (!text) return;
    commandText = text;
    runningCommand = true;
    try {
      const res = await fetch('/api/v1/superadmin/ai-command', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ command: text, ...(selectedAgent ? { agentId: selectedAgent } : {}) })
      });
      const data = await res.json();
      commandResult = data.ok ? data.data : { error: data.error?.message || 'Command failed' };
    } finally {
      runningCommand = false;
    }
  }

  onMount(loadDashboard);
</script>

<svelte:head>
  <title>Telebey Super Admin & AI Control Center</title>
</svelte:head>

<div class="sa-shell" class:dark>
  <aside class="sa-sidebar" aria-label="Super Admin Navigation">
    <div class="sa-brand">
      <strong>Telebey</strong>
      <span>Super Admin</span>
    </div>
    <nav class="sa-nav">
      {#each SECTIONS as s}
        <button
          type="button"
          class:active={activeSection === s.id}
          on:click={() => (activeSection = s.id)}
        >
          {s.label}
        </button>
      {/each}
    </nav>
  </aside>

  <main class="sa-main">
    <header class="sa-topbar">
      <div class="sa-controls">
        <input
          type="search"
          placeholder="Search customers, providers, commands..."
          bind:value={searchQuery}
          aria-label="Global search"
        />
        <select bind:value={countryFilter} on:change={loadDashboard} aria-label="Country filter">
          <option value="">All Markets</option>
          <option value="SA">Saudi Arabia (SA)</option>
          <option value="AE">UAE (AE)</option>
          <option value="NL">Netherlands (NL)</option>
          <option value="BE">Belgium (BE)</option>
          <option value="EU">European Union</option>
        </select>
        <select bind:value={currencyFilter} on:change={loadDashboard} aria-label="Currency filter">
          <option value="SAR">SAR</option>
          <option value="AED">AED</option>
          <option value="EUR">EUR</option>
          <option value="USD">USD</option>
          <option value="GBP">GBP</option>
        </select>
      </div>
      <div class="sa-actions">
        <button type="button" class="sa-btn" on:click={loadDashboard}>Refresh</button>
        <button type="button" class="sa-btn" on:click={() => (dark = !dark)}>
          {dark ? 'Light Theme' : 'Dark Theme'}
        </button>
      </div>
    </header>

    {#if loading}
      <section class="sa-card"><p>Loading verified platform telemetry...</p></section>
    {:else if errorMsg}
      <section class="sa-card sa-warn">
        <h2>Authorized Access Required</h2>
        <p>{errorMsg}</p>
      </section>
      {#if catalogItems.length > 0}
        <section class="sa-card" style="margin-top: 1rem;">
          <h3>Global Electronics &amp; Telecom Product Catalog ({catalogMeta.count} imported · {catalogMeta.categoriesCount} categories)</h3>
          <p>Verified Open Icecat products with GS1 EAN-13 GTINs, Telebey SKUs, technical specifications, and optimized WebP/AVIF photography. Manage full imports, data sources, QC &amp; markets in <a href="https://admin.telebey.com/telebey/catalog" target="_blank" rel="noopener">admin.telebey.com/telebey/catalog</a>.</p>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:0.75rem;margin-top:0.85rem;">
            {#each catalogItems as p (p.id)}
              <a href={p.status === 'published' ? `/products/${p.brandSlug}/${p.slug}` : 'https://admin.telebey.com/telebey/catalog'} style="display:flex;gap:0.65rem;align-items:center;padding:0.65rem;border:1px solid rgba(15,23,42,0.1);border-radius:10px;text-decoration:none;color:inherit;background:#fff;">
                <img src={p.primaryImageUrl} alt={p.name} width="48" height="48" style="object-fit:contain;border-radius:6px;background:#f8fafc;" />
                <div style="min-width:0;">
                  <strong style="display:block;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{p.name}</strong>
                  <small style="display:block;opacity:0.75;">{p.primarySku} · {p.specCount} specs · {p.status}</small>
                </div>
              </a>
            {/each}
          </div>
        </section>
      {/if}
    {:else if overview}
      <section class="sa-kpis">
        <article class="sa-card">
          <small>Registered Customers</small>
          <strong>{overview.businessOverview.totalRegisteredCustomers}</strong>
          <span>Active: {overview.businessOverview.activeCustomers}</span>
        </article>
        <article class="sa-card">
          <small>Active Subscriptions</small>
          <strong>{overview.businessOverview.activeSubscriptions}</strong>
          <span>eSIM: {overview.businessOverview.activeEsimProfiles} · SIM: {overview.businessOverview.activePhysicalSims}</span>
        </article>
        <article class="sa-card">
          <small>Confirmed Revenue (USD)</small>
          <strong>${(overview.businessOverview.financials.confirmed.orderRevenueUsdCents / 100).toFixed(2)}</strong>
          <span>Pending: ${(overview.businessOverview.financials.pending.processingOrdersUsdCents / 100).toFixed(2)}</span>
        </article>
        <article class="sa-card">
          <small>System & Security Score</small>
          <strong>{overview.infrastructureAndSecurity.overallHealthScore}/100</strong>
          <span>Security: {overview.infrastructureAndSecurity.securityPostureScore}/100 · Audit Intact: {overview.governance.auditChainIntact ? 'Yes' : 'No'}</span>
        </article>
      </section>

      <section class="sa-grid">
        <div class="sa-card">
          <h3>Telecom & MVNO Control</h3>
          <p>NOC Status: <b>{overview.telecomCenter.nocStatus}</b> · Active Provider: <b>{overview.telecomCenter.activeProvider}</b></p>
          <p>Configured MNOs: <b>{overview.telecomCenter.configuredMnoOperators}</b> · Roaming Zones: <b>{overview.telecomCenter.roamingZones}</b></p>
          <p>SPN TELEBEY Verified: <b>{overview.telecomCenter.spnGate.verified ? 'Yes' : 'Pending Dubai du/Etisalat Test'}</b></p>
        </div>

        <div class="sa-card">
          <h3>Financial & B2B Control</h3>
          <p>Reconciliation: <b>{overview.financialCenter.reconciliationStatus}</b> · Trial Balance Balanced: <b>{overview.financialCenter.trialBalanceClean ? 'Yes' : 'No'}</b></p>
          <p>Gateways: <b>{overview.financialCenter.configuredGateways}</b> · Orgs: <b>{overview.b2bAndResellers.totalOrganizations}</b> · White-Label: <b>{overview.b2bAndResellers.whiteLabelTenants}</b></p>
          <p>Pending Approvals: <b>{overview.governance.pendingApprovalsCount}</b> · Unread Alerts: <b>{overview.governance.unreadNotificationsCount}</b></p>
        </div>
      </section>

      {#if catalogItems.length > 0}
        <section class="sa-card">
          <h3>Global Electronics &amp; Telecom Product Catalog ({catalogMeta.count} imported · {catalogMeta.categoriesCount} categories)</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:0.75rem;margin-top:0.75rem;">
            {#each catalogItems as p (p.id)}
              <a href={p.status === 'published' ? `/products/${p.brandSlug}/${p.slug}` : 'https://admin.telebey.com/telebey/catalog'} style="display:flex;gap:0.65rem;align-items:center;padding:0.65rem;border:1px solid rgba(15,23,42,0.1);border-radius:10px;text-decoration:none;color:inherit;background:#fff;">
                <img src={p.primaryImageUrl} alt={p.name} width="48" height="48" style="object-fit:contain;border-radius:6px;background:#f8fafc;" />
                <div style="min-width:0;">
                  <strong style="display:block;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{p.name}</strong>
                  <small style="display:block;opacity:0.75;">{p.primarySku} · {p.specCount} specs · {p.status}</small>
                </div>
              </a>
            {/each}
          </div>
        </section>
      {/if}

      <section class="sa-card sa-ai">
        <h3>AI Command Center (8 Specialized Agents — Read-Only & Approval-Gated)</h3>
        <div class="sa-ai-bar">
          <select bind:value={selectedAgent} aria-label="Select AI agent">
            <option value="">Auto-Route Agent</option>
            {#each agents as a}
              <option value={a.id}>#{a.number} {a.name}</option>
            {/each}
          </select>
          <input
            type="text"
            placeholder="Ask an operational question (e.g., Show all providers experiencing connectivity issues)..."
            bind:value={commandText}
            on:keydown={(e) => e.key === 'Enter' && runCommand()}
          />
          <button type="button" class="sa-btn primary" disabled={runningCommand} on:click={() => runCommand()}>
            {runningCommand ? 'Running...' : 'Run Command'}
          </button>
        </div>

        <div class="sa-chips">
          {#each QUICK_COMMANDS as q}
            <button type="button" class="sa-chip" on:click={() => runCommand(q)}>{q}</button>
          {/each}
        </div>

        {#if commandResult}
          <div class="sa-ai-out">
            {#if commandResult.error}
              <p class="sa-err">{commandResult.error}</p>
            {:else}
              <p><b>Agent #{commandResult.agent.number} — {commandResult.agent.name}</b> ({commandResult.durationMs}ms)</p>
              <h4>Observations</h4>
              <ul>{#each commandResult.observations as o}<li>{o}</li>{/each}</ul>
              <h4>Recommendations</h4>
              <ul>{#each commandResult.recommendations as r}<li>{r}</li>{/each}</ul>
              {#if commandResult.approvalRequest}
                <p class="sa-approval">Human Approval Required: <b>{commandResult.approvalRequest.id}</b> — {commandResult.approvalRequest.title}</p>
              {/if}
            {/if}
          </div>
        {/if}
      </section>
    {/if}
  </main>
</div>

<style>
  .sa-shell {
    display: grid;
    grid-template-columns: 240px 1fr;
    min-height: 82vh;
    background: #f5f7fb;
    color: #0f172a;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .sa-shell.dark {
    background: #0b1220;
    color: #e2e8f0;
  }
  .sa-sidebar {
    padding: 1.25rem;
    background: #ffffff;
    border-right: 1px solid rgba(15, 23, 42, 0.08);
  }
  .dark .sa-sidebar {
    background: #111a2e;
    border-color: rgba(255, 255, 255, 0.08);
  }
  .sa-brand {
    display: flex;
    flex-direction: column;
    margin-bottom: 1rem;
  }
  .sa-brand strong { font-size: 1.25rem; color: #2296f3; }
  .sa-brand span { font-size: 0.78rem; opacity: 0.7; }
  .sa-nav { display: flex; flex-direction: column; gap: 0.35rem; }
  .sa-nav button {
    text-align: left;
    padding: 0.55rem 0.75rem;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 0.9rem;
  }
  .sa-nav button.active, .sa-nav button:hover {
    background: rgba(34, 150, 243, 0.12);
    color: #2296f3;
    font-weight: 600;
  }
  .sa-main { padding: 1.5rem; display: flex; flex-direction: column; gap: 1rem; }
  .sa-topbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem; }
  .sa-controls, .sa-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .sa-controls input, .sa-controls select, .sa-ai-bar input, .sa-ai-bar select {
    padding: 0.55rem 0.85rem;
    border-radius: 999px;
    border: 0;
    background: #ffffff;
    color: inherit;
  }
  .dark .sa-controls input, .dark .sa-controls select, .dark .sa-ai-bar input, .dark .sa-ai-bar select {
    background: #18233a;
  }
  .sa-btn {
    padding: 0.55rem 1rem;
    border-radius: 999px;
    border: 0;
    background: #e2e8f0;
    color: #0f172a;
    font-weight: 600;
    cursor: pointer;
  }
  .dark .sa-btn { background: #1e293b; color: #f8fafc; }
  .sa-btn.primary { background: #2296f3; color: #ffffff; }
  .sa-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; }
  .sa-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem; }
  .sa-card {
    background: #ffffff;
    border-radius: 16px;
    padding: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .dark .sa-card { background: #111a2e; }
  .sa-kpis strong { font-size: 1.65rem; }
  .sa-ai-bar { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .sa-ai-bar input { flex: 1; min-width: 240px; }
  .sa-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.5rem; }
  .sa-chip {
    border: 0;
    border-radius: 999px;
    padding: 0.35rem 0.75rem;
    font-size: 0.8rem;
    background: rgba(34, 150, 243, 0.12);
    color: #2296f3;
    cursor: pointer;
    white-space: nowrap;
  }
  @media (max-width: 860px) {
    .sa-shell { grid-template-columns: minmax(0, 1fr); }
    .sa-sidebar { border-right: 0; border-bottom: 1px solid rgba(15, 23, 42, 0.08); }
    .sa-nav, .sa-chips, .sa-actions { flex-direction: row; flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; padding-block: 4px; scrollbar-width: none; }
    .sa-nav::-webkit-scrollbar, .sa-chips::-webkit-scrollbar, .sa-actions::-webkit-scrollbar { display: none; }
    .sa-nav > *, .sa-chips > *, .sa-actions > * { flex: none; white-space: nowrap; }
  }
  .sa-ai-out { margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid rgba(148, 163, 184, 0.25); }
  .sa-approval { padding: 0.6rem 0.9rem; border-radius: 10px; background: rgba(245, 158, 11, 0.15); }
  .sa-err { color: #ef4444; }
  @media (max-width: 820px) {
    .sa-shell { grid-template-columns: 1fr; }
  }
</style>
