<script lang="ts">
  import { onMount } from 'svelte';
  import { swipeRow } from '$lib/swipeRow';

  let products: any[] = [];
  let selectedCategory = '';
  let question = 'How do I authenticate and provision a sandbox eSIM?';
  let language = 'typescript';
  let aiReply: Record<string, any> | null = null;
  let asking = false;

  async function loadMarketplace() {
    const qs = selectedCategory ? `?category=${selectedCategory}` : '';
    const res = await fetch(`/api/v1/developers/marketplace${qs}`);
    if (res.ok) {
      const json = await res.json();
      products = json.data?.products ?? [];
    }
  }

  async function askAssistant() {
    if (!question.trim()) return;
    asking = true;
    try {
      const res = await fetch('/api/v1/developers/ai-assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, language })
      });
      const json = await res.json();
      aiReply = json.ok ? json.data : null;
    } finally {
      asking = false;
    }
  }

  onMount(loadMarketplace);
</script>

<svelte:head>
  <title>Telebey Developers — API Portal & Marketplace</title>
</svelte:head>

<div class="dev-wrap">
  <header class="dev-hero">
    <div>
      <span class="dev-badge">developers.telebey.com · OpenAPI 3.1 · TM Forum Ready</span>
      <h1>Telebey Developer Ecosystem & API Marketplace</h1>
      <p>
        Build global eSIM, SIM, roaming, subscription, and multi-currency telecom applications using OAuth 2.0 credentials,
        an isolated sandbox, signed webhooks, and auto-generated SDKs in 8 languages.
      </p>
      <div class="dev-links">
        <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" class="dev-btn primary">OpenAPI 3.1 Spec</a>
        <a href="/api/v1/developer/portal" target="_blank" rel="noreferrer" class="dev-btn">Portal JSON Spec</a>
        <a href="/login" class="dev-btn">Developer Sign In</a>
      </div>
    </div>
  </header>

  <section class="dev-section">
    <div class="dev-head">
      <h2>API Marketplace Catalogue</h2>
      <div class="dev-tabs" use:swipeRow={selectedCategory}>
        {#each ['', 'CUSTOMER', 'PRODUCT', 'TELECOM', 'FINANCIAL', 'PARTNER'] as cat}
          <button
            type="button"
            class:active={selectedCategory === cat}
            aria-pressed={selectedCategory === cat}
            on:click={() => {
              selectedCategory = cat;
              loadMarketplace();
            }}
          >
            {cat || 'All APIs'}
          </button>
        {/each}
      </div>
    </div>

    <div class="dev-grid">
      {#each products as p}
        <article class="dev-card">
          <div class="dev-card-top">
            <span class="dev-cat">{p.category}</span>
            <small>{p.rateLimitPerMin} req/min · Sandbox {p.sandboxAvailable ? 'Yes' : 'No'}</small>
          </div>
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <div class="dev-eps">
            {#each p.endpoints as ep}<code>{ep}</code>{/each}
          </div>
          <small>Commercial models: {p.commercialModels.join(', ')}</small>
        </article>
      {/each}
    </div>
  </section>

  <section class="dev-section dev-ai">
    <h2>AI Developer Assistant (Grounded in Live OpenAPI 3.1)</h2>
    <div class="dev-ai-bar">
      <select bind:value={language} aria-label="SDK language">
        {#each ['typescript', 'javascript', 'python', 'php', 'csharp', 'java', 'swift', 'kotlin'] as l}
          <option value={l}>{l}</option>
        {/each}
      </select>
      <input type="text" bind:value={question} placeholder="Ask about endpoints, OAuth 2.0, webhooks, errors, or SDKs..." />
      <button type="button" class="dev-btn primary" disabled={asking} on:click={askAssistant}>
        {asking ? 'Analyzing...' : 'Ask AI'}
      </button>
    </div>

    {#if aiReply}
      <div class="dev-ai-result">
        <p><b>Verified OpenAPI {aiReply.groundedInOpenApiVersion}</b> ({aiReply.verifiedEndpointsCount} live endpoints, zero invented routes)</p>
        <ul>{#each aiReply.guidance as g}<li>{g}</li>{/each}</ul>
        <pre><code>{aiReply.codeExample.snippet}</code></pre>
      </div>
    {/if}
  </section>
</div>

<style>
  .dev-wrap { max-width: 1120px; margin: 0 auto; padding: 2rem 1.25rem 4rem; display: flex; flex-direction: column; gap: 2rem; }
  .dev-hero { background: #0f172a; color: #f8fafc; border-radius: 20px; padding: 2rem; }
  .dev-badge { display: inline-block; padding: 0.3rem 0.75rem; border-radius: 999px; background: rgba(34, 150, 243, 0.22); color: #7dd3fc; font-size: 0.8rem; font-weight: 600; }
  .dev-hero h1 { margin: 0.75rem 0 0.5rem; font-size: clamp(1.6rem, 3vw, 2.3rem); }
  .dev-hero p { max-width: 720px; opacity: 0.88; line-height: 1.55; }
  .dev-links { display: flex; flex-wrap: wrap; gap: 0.65rem; margin-top: 1.25rem; }
  .dev-btn { padding: 0.6rem 1.1rem; border-radius: 999px; border: 0; background: #e2e8f0; color: #0f172a; text-decoration: none; font-weight: 600; cursor: pointer; }
  .dev-btn.primary { background: #2296f3; color: #ffffff; }
  .dev-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 1rem; }
  .dev-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .dev-tabs button { border: 0; border-radius: 999px; padding: 0.45rem 0.9rem; background: #eef2f7; cursor: pointer; font-weight: 600; white-space: nowrap; }
  .dev-tabs button.active { background: #2296f3; color: #ffffff; }
  @media (max-width: 860px) {
    .dev-links, .dev-tabs { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; padding-block: 4px; scrollbar-width: none; max-width: 100%; }
    .dev-links::-webkit-scrollbar, .dev-tabs::-webkit-scrollbar { display: none; }
    .dev-links > *, .dev-tabs > * { flex: none; white-space: nowrap; }
  }
  .dev-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1rem; }
  .dev-card { background: #ffffff; border-radius: 16px; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.6rem; }
  .dev-card-top { display: flex; justify-content: space-between; align-items: center; }
  .dev-cat { font-size: 0.72rem; font-weight: 700; padding: 0.25rem 0.6rem; border-radius: 999px; background: rgba(34, 150, 243, 0.12); color: #2296f3; }
  .dev-eps { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .dev-eps code { font-size: 0.75rem; background: #f1f5f9; padding: 0.2rem 0.45rem; border-radius: 6px; }
  .dev-ai { background: #ffffff; border-radius: 16px; padding: 1.5rem; }
  .dev-ai-bar { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
  .dev-ai-bar input, .dev-ai-bar select { padding: 0.6rem 0.9rem; border-radius: 999px; border: 0; background: #f1f5f9; }
  .dev-ai-bar input { flex: 1; min-width: 240px; }
  .dev-ai-result { margin-top: 1rem; }
  .dev-ai-result pre { background: #0f172a; color: #e2e8f0; padding: 1rem; border-radius: 12px; overflow-x: auto; }
</style>
