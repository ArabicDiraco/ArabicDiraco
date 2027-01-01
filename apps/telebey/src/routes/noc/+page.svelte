<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let countryFilter = 'ALL';
  let techFilter = 'ALL';
  let aiAgentId = data.aiAgents[0]?.id ?? 'network_monitoring';
  let aiPrompt = 'Summarize observed provider quality and active anomalies in Saudi Arabia.';
  let aiBusy = false;
  let aiOut: {
    actionLevel: string;
    findings: string[];
    recommendations: string[];
    supportingMeasurements: Array<{ sampleId: string; providerId: string; metricType: string; metricValue: number; dataSource: string }>;
    approvalRequest?: { id: string } | null;
  } | null = null;

  $: filteredCountries = (data.map?.countries ?? []).filter((c) => {
    if (countryFilter !== 'ALL' && c.countryCode !== countryFilter) return false;
    if (techFilter !== 'ALL' && !c.operators.some((o) => o.technologies.includes(techFilter as never))) return false;
    return true;
  });

  // Simple equirectangular projection into a 720x320 SVG viewport
  const projX = (lng: number) => ((lng + 180) / 360) * 720;
  const projY = (lat: number) => ((90 - lat) / 180) * 320;

  async function runNetworkAi() {
    if (!aiPrompt.trim() || aiBusy) return;
    aiBusy = true;
    aiOut = null;
    try {
      const res = await fetch('/api/v1/netintel/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          agentId: aiAgentId,
          country: countryFilter === 'ALL' ? 'SA' : countryFilter,
          prompt: aiPrompt.trim()
        })
      });
      const json = await res.json();
      if (res.ok) aiOut = json.data;
    } finally {
      aiBusy = false;
    }
  }
</script>

<svelte:head>
  <title>Global Network Intelligence &amp; NOC | Telebey</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="noc-hero">
  <div class="tb-container">
    <p class="noc-kicker">TELEBEY GLOBAL NETWORK INTELLIGENCE &amp; AI NOC</p>
    <h1>Network Operations Command Center</h1>
    <p class="noc-sub">
      Auditable provider telemetry, interactive global coverage topology, verified roaming intelligence, predictive anomaly separation, and 4-level governed AI network control.
    </p>
  </div>
</section>

<div class="tb-container noc-body">
  {#if !data.authorized}
    <section class="panel">
      <h2>Authorized NOC / Super Admin Access Required</h2>
      <p class="fine">Sign in to Telebey Admin to view live telemetry, network maps, incidents, and AI network control.</p>
    </section>
  {:else if data.map}
    <section class="panel">
      <div class="panel-head">
        <h2>Interactive Global Network Map</h2>
        <div class="noc-filters">
          <select class="input" bind:value={countryFilter} aria-label="Filter by country">
            <option value="ALL">All Markets ({data.map.countries.length})</option>
            {#each data.map.countries as c (c.countryCode)}
              <option value={c.countryCode}>{c.countryCode} — {c.countryName}</option>
            {/each}
          </select>
          <select class="input" bind:value={techFilter} aria-label="Filter by technology">
            <option value="ALL">All Technologies</option>
            <option value="5G_SA">5G SA</option>
            <option value="5G_NSA">5G NSA</option>
            <option value="4G_LTE">4G LTE</option>
          </select>
        </div>
      </div>

      <svg class="noc-map" viewBox="0 0 720 320" role="img" aria-label="Global Telebey provider topology map">
        <rect x="0" y="0" width="720" height="320" rx="14" fill="#0B1220" />
        <line x1="0" y1="160" x2="720" y2="160" stroke="#1E293B" stroke-dasharray="4 4" />
        <line x1="360" y1="0" x2="360" y2="320" stroke="#1E293B" stroke-dasharray="4 4" />
        {#each filteredCountries as c (c.countryCode)}
          {@const cx = projX(c.coordinates.lng)}
          {@const cy = projY(c.coordinates.lat)}
          {@const fill = c.healthStatus === 'incident_active' ? '#EF4444' : c.healthStatus === 'degraded' ? '#F59E0B' : '#22C55E'}
          <circle {cx} {cy} r="9" {fill} fill-opacity="0.25" />
          <circle {cx} {cy} r="4.5" {fill} />
          <text x={cx + 8} y={cy + 4} fill="#F8FAFC" font-size="10" font-weight="700">{c.countryCode}</text>
        {/each}
      </svg>
      <p class="fine">{data.map.coverageDisclaimer}</p>

      <div class="rows">
        {#each filteredCountries as c (c.countryCode)}
          <div class="row">
            <span><strong>{c.countryCode} ({c.countryName})</strong> · {c.operators.map((o) => `${o.name} [${o.technologies.join('/')}]`).join(', ')}</span>
            <span class="status" class:status--ok={c.healthStatus === 'healthy'} class:status--bad={c.healthStatus === 'incident_active'}>{c.healthStatus}</span>
          </div>
        {/each}
      </div>
    </section>

    <div class="noc-cols">
      <section class="panel">
        <div class="panel-head"><h2>Auditable Provider Quality Scores</h2></div>
        {#if data.map.providerScores.length === 0}
          <p class="fine">No telemetry samples ingested yet — Telebey never fabricates provider scores.</p>
        {:else}
          <div class="rows">
            {#each data.map.providerScores as p (p.providerId)}
              <div class="row">
                <span><strong>{p.providerId}</strong> ({p.sampleCount} samples · measured: {p.provenance.directlyMeasuredSamples})</span>
                <strong>{p.qualityScore ?? 'N/A'}/100</strong>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section class="panel">
        <div class="panel-head"><h2>Predictive Monitor &amp; Incidents ({data.incidents.length})</h2></div>
        {#if data.predictive}
          <p class="fine">
            Confirmed incidents: {data.predictive.counts.confirmedIncidents} · Anomalies: {data.predictive.counts.detectedAnomalies} · Forecasts: {data.predictive.counts.forecasts}
          </p>
        {/if}
        <div class="rows">
          {#each data.incidents.slice(0, 6) as inc (inc.id)}
            <div class="row">
              <span><strong>[{inc.severity}] {inc.title}</strong> ({inc.affectedCountries.join(', ')})</span>
              <span class="status">{inc.status}</span>
            </div>
          {/each}
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>9-Agent AI Network Control (4-Level Approval Framework)</h2></div>
      <div class="noc-filters">
        <select class="input" bind:value={aiAgentId} aria-label="Select Network AI agent">
          {#each data.aiAgents as a (a.id)}
            <option value={a.id}>{a.name} ({a.defaultLevel})</option>
          {/each}
        </select>
        <input class="input" type="text" bind:value={aiPrompt} aria-label="Network AI prompt" />
        <button type="button" class="btn btn--small" on:click={runNetworkAi} disabled={aiBusy}>{aiBusy ? 'Analyzing…' : 'Run Agent'}</button>
      </div>
      {#if aiOut}
        <div class="noc-ai-out">
          <p><strong>Governance Level:</strong> {aiOut.actionLevel}</p>
          {#each aiOut.findings as f}<p>{f}</p>{/each}
          {#each aiOut.recommendations as r}<p class="fine">Recommendation: {r}</p>{/each}
          {#if aiOut.approvalRequest}
            <p class="fine">LEVEL 4 RESTRICTED: Human approval created ({aiOut.approvalRequest.id}) — zero changes executed.</p>
          {/if}
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .noc-hero { background: var(--blue); color: var(--ink); padding-block: 2.25rem; }
  .noc-kicker { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 0.5rem; }
  .noc-hero h1 { font-size: clamp(1.9rem, 4vw, 2.7rem); }
  .noc-sub { max-width: 70ch; margin-top: 0.65rem; line-height: 1.5; }
  .noc-body { display: grid; gap: 1.25rem; padding-block: 2rem 4rem; }
  .noc-filters { display: flex; flex-wrap: wrap; gap: 0.55rem; margin-top: 0.5rem; }
  .noc-filters .input { flex: 1; min-width: 170px; }
  .noc-map { width: 100%; height: auto; margin-block: 0.9rem; display: block; }
  .noc-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.25rem; }
  .noc-ai-out { margin-top: 0.85rem; display: grid; gap: 0.4rem; }
</style>
