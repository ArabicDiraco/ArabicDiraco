<script lang="ts">
  import { page } from '$app/stores';
  import { formatDate, formatMoney } from '$lib/payment';

  /** Every receipt as a small paper slip; each opens the full receipt to view or print. */
  $: receipts = ($page.data.receipts ?? []) as import('$lib/server/store').Receipt[];
</script>

<svelte:head>
  <title>Receipts — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<header class="head rise">
  <p class="kicker">Dashboard</p>
  <h1>Receipts</h1>
  <p class="lead">Every payment has its own receipt. Open one to see it in full or print it.</p>
</header>

{#if receipts.length}
  <div class="grid">
    {#each receipts as r, i (r.id)}
      <a href="/payments/{r.id}" class="slip rise" style="--d: {Math.min(i, 8) * 50}ms">
        <div class="paper">
          <span class="check" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg></span>
          <p class="amount">{formatMoney(r.amount, r.currency)}</p>
          <p class="to">paid to DIRACO</p>
          <dl>
            <div><dt>Receipt</dt><dd>{r.id}</dd></div>
            <div><dt>Invoice</dt><dd>{r.reference}</dd></div>
            <div><dt>Date</dt><dd>{formatDate(r.createdAtUtc).replace(/,.*$/, '')}</dd></div>
          </dl>
        </div>
        <span class="open">Open receipt <span aria-hidden="true">›</span></span>
      </a>
    {/each}
  </div>
{:else}
  <div class="card empty rise">
    <h2>No receipts yet</h2>
    <p>When you pay an invoice in the Diraco Pay app, its receipt shows up here.</p>
    <a href="/app" class="btn">Get the App</a>
  </div>
{/if}

<style>
  .head {
    margin-bottom: 1.75rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(2rem, 3.4vw, 2.75rem);
    letter-spacing: -0.035em;
    line-height: 1.05;
  }

  .lead {
    margin: 0.75rem 0 0;
    color: var(--ad-muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 1.5rem;
  }

  .slip {
    display: grid;
    gap: 0.875rem;
    padding: 1.25rem 1.25rem 1rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    border: 1px solid var(--ad-border);
    color: inherit;
    transition: border-color 0.2s ease;
    text-decoration: none;
  }

  .slip:hover {
    border-color: var(--ad-border-strong);
  }

  .paper {
    position: relative;
    display: grid;
    justify-items: center;
    margin-bottom: 0.5rem;
    padding: 1.25rem 1rem 1.5rem;
    background: #ffffff;
    border-bottom: 1px solid var(--ad-line);
    text-align: center;
  }

  .check {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    margin-bottom: 0.625rem;
    border-radius: 50%;
    background: var(--ad-ink);
    color: #ffffff;
  }

  .amount {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: 1.5rem;
    letter-spacing: -0.02em;
    color: var(--ad-ink);
  }

  .to {
    margin: 0 0 0.875rem;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  dl {
    width: 100%;
    margin: 0;
    font-size: 0.8125rem;
    text-align: left;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.4375rem 0;
    border-top: 1px dashed var(--ad-line);
  }

  dt {
    color: var(--ad-muted);
  }

  dd {
    margin: 0;
    font-weight: 500;
    color: var(--ad-ink);
  }

  .open {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
    text-align: center;
  }

  .empty {
    padding-block: 2.5rem;
    text-align: center;
  }

  .empty h2 {
    margin: 0 0 0.5rem;
    font-size: 1.25rem;
  }

  .empty p {
    margin: 0 0 1.25rem;
    color: var(--ad-muted);
  }

  .rise {
    animation: rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
    animation-delay: var(--d, 0ms);
  }

  @keyframes rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: none; }
  }

  @media (prefers-reduced-motion: reduce) {
    .rise { animation: none; }
  }
</style>
