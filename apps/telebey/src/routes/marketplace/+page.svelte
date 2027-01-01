<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  let country = 'SA';
  let policy: 'lowest_cost' | 'best_quality' | 'geographic_priority' | 'failover' = 'lowest_cost';
  let routingBusy = false;
  let routingOut: {
    selectedPrimary: { supplierName: string; productName: string; buyerOfferMinor: number; currency: string; reliabilityScore: number } | null;
    failoverCandidates: Array<{ supplierName: string; productName: string; reliabilityScore: number }>;
    safetyNotice: string;
  } | null = null;

  let quoteProductId = data.products[0]?.id ?? '';
  let quoteQty = 100;
  let quoteCurrency = 'EUR';
  let quoteBusy = false;
  let quoteErr = '';
  let quoteOut: {
    productName: string;
    quantity: number;
    currency: string;
    volumeDiscountPct: number;
    buyerUnitPriceMinor: number;
    buyerTotalMinor: number;
  } | null = null;

  async function runRouting() {
    routingBusy = true;
    routingOut = null;
    try {
      const res = await fetch('/api/v1/marketplace/routing', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ country, policy })
      });
      const json = await res.json();
      if (res.ok) routingOut = json.data;
    } finally {
      routingBusy = false;
    }
  }

  async function runQuote() {
    if (!quoteProductId) return;
    quoteBusy = true;
    quoteErr = '';
    quoteOut = null;
    try {
      const res = await fetch('/api/v1/marketplace/quotes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ productId: quoteProductId, quantity: Number(quoteQty), targetCurrency: quoteCurrency })
      });
      const json = await res.json();
      if (!res.ok) quoteErr = json?.error?.message || 'Unable to generate quote.';
      else quoteOut = json.data.quote;
    } finally {
      quoteBusy = false;
    }
  }

  const fmt = (minor: number, cur: string) => `${cur} ${(minor / 100).toFixed(2)}`;
</script>

<svelte:head>
  <title>Global Telecom Wholesale Exchange | Telebey</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="mkt-hero">
  <div class="tb-container">
    <p class="mkt-kicker">TELEBEY GLOBAL TELECOM MARKETPLACE &amp; WHOLESALE EXCHANGE</p>
    <h1>Wholesale Telecom Exchange</h1>
    <p class="mkt-sub">
      Verified MNOs, MVNOs, eSIM, Roaming, IoT, and A2P Messaging suppliers connected to qualified telecom buyers through standardized APIs, deterministic smart routing, and immutable double-entry settlement.
    </p>
  </div>
</section>

<div class="tb-container mkt-body">
  <section class="panel">
    <div class="panel-head">
      <h2>Verified Wholesale Catalog ({data.products.length})</h2>
      <a class="link" href="/api/v1/openapi.json">OpenAPI 3.1</a>
    </div>
    {#if data.products.length === 0}
      <p class="fine">No verified wholesale offers published yet. Suppliers onboard via POST /api/v1/marketplace/suppliers and publish after Super Admin KYB verification.</p>
    {:else}
      <div class="rows">
        {#each data.products as p (p.id)}
          <div class="row">
            <span><strong>{p.name}</strong> · {p.supplierName} · [{p.categoryGroup}] ({p.countryCoverage.join(', ')})</span>
            <strong>{fmt(p.buyerUnitOfferMinor, p.currency)} / unit (MOQ {p.minOrderQty})</strong>
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <div class="mkt-cols">
    <section class="panel">
      <div class="panel-head"><h2>Smart Provider Routing</h2></div>
      <div class="mkt-controls">
        <input class="input" type="text" bind:value={country} placeholder="Country (SA, AE, NL…)" aria-label="Country code" />
        <select class="input" bind:value={policy} aria-label="Routing policy">
          <option value="lowest_cost">Lowest Cost</option>
          <option value="best_quality">Best Quality</option>
          <option value="geographic_priority">Geographic Priority</option>
          <option value="failover">Failover Priority</option>
        </select>
        <button type="button" class="btn btn--small" on:click={runRouting} disabled={routingBusy}>
          {routingBusy ? 'Routing…' : 'Evaluate Route'}
        </button>
      </div>
      {#if routingOut}
        <div class="mkt-out">
          {#if routingOut.selectedPrimary}
            <p><strong>Primary:</strong> {routingOut.selectedPrimary.supplierName} — {routingOut.selectedPrimary.productName} ({fmt(routingOut.selectedPrimary.buyerOfferMinor, routingOut.selectedPrimary.currency)}, reliability {routingOut.selectedPrimary.reliabilityScore})</p>
          {:else}
            <p class="fine">No verified offers currently cover {country}.</p>
          {/if}
          <p class="fine">{routingOut.safetyNotice}</p>
        </div>
      {/if}
    </section>

    <section class="panel">
      <div class="panel-head"><h2>Wholesale Quotation Calculator</h2></div>
      <div class="mkt-controls">
        <select class="input" bind:value={quoteProductId} aria-label="Select product">
          {#each data.products as p (p.id)}
            <option value={p.id}>{p.name} ({p.supplierName})</option>
          {/each}
        </select>
        <input class="input" type="number" min="1" bind:value={quoteQty} aria-label="Quantity" />
        <select class="input" bind:value={quoteCurrency} aria-label="Currency">
          <option value="EUR">EUR</option>
          <option value="SAR">SAR</option>
          <option value="AED">AED</option>
          <option value="USD">USD</option>
          <option value="GBP">GBP</option>
        </select>
        <button type="button" class="btn btn--small" on:click={runQuote} disabled={quoteBusy || !quoteProductId}>
          {quoteBusy ? 'Quoting…' : 'Get Quote'}
        </button>
      </div>
      {#if quoteErr}<p class="mkt-err">{quoteErr}</p>{/if}
      {#if quoteOut}
        <div class="mkt-out">
          <p><strong>{quoteOut.productName}</strong> × {quoteOut.quantity} (volume discount {quoteOut.volumeDiscountPct}%)</p>
          <p>Buyer Unit: <strong>{fmt(quoteOut.buyerUnitPriceMinor, quoteOut.currency)}</strong> · Total: <strong>{fmt(quoteOut.buyerTotalMinor, quoteOut.currency)}</strong></p>
        </div>
      {/if}
    </section>
  </div>

  <section class="panel">
    <div class="panel-head"><h2>Verified Suppliers ({data.suppliers.length}) &amp; 9 AI Exchange Agents</h2></div>
    <div class="rows">
      {#each data.suppliers as s (s.id)}
        <div class="row">
          <span><strong>{s.companyName}</strong> ({s.category}) · Countries: {s.supportedCountries.join(', ')}</span>
          <span class="status status--ok">Reliability {s.reliabilityScore} · {s.uptimePct}% uptime</span>
        </div>
      {/each}
      <p class="fine">AI Intelligence Agents active via /api/v1/marketplace/ai: {data.aiAgents.map((a) => a.name).join(', ')}.</p>
    </div>
  </section>
</div>

<style>
  .mkt-hero { background: var(--blue); color: var(--ink); padding-block: 2.5rem; }
  .mkt-kicker { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 0.5rem; }
  .mkt-hero h1 { font-size: clamp(1.9rem, 4vw, 2.8rem); }
  .mkt-sub { max-width: 70ch; margin-top: 0.75rem; line-height: 1.5; }
  .mkt-body { display: grid; gap: 1.25rem; padding-block: 2rem 4rem; }
  .mkt-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.25rem; }
  .mkt-controls { display: flex; flex-wrap: wrap; gap: 0.55rem; margin-top: 0.75rem; }
  .mkt-controls .input { flex: 1; min-width: 120px; }
  .mkt-out { margin-top: 0.75rem; display: grid; gap: 0.35rem; }
  .mkt-err { color: #b42318; margin-top: 0.5rem; font-weight: 600; }
</style>
