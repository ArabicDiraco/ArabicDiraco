<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import AssetTable from '$components/markets/AssetTable.svelte';
  import { tradingDay } from '$lib/markets/format';

  export let data;
</script>

<SeoHead
  title="Stocks — Markets — Arabic Diraco"
  description={data.practice ? 'The biggest US companies and index funds, to practise investing with made-up prices.' : 'Prices of the biggest US companies, with charts and company profiles.'}
/>

<div class="au-page">
  <a class="ad-back" href="/markets">Markets</a>

  <header class="au-hero">
    <div>
      <p class="au-hero-small">US market</p>
      <h1 class="au-hero-big">Stocks</h1>
    </div>
  </header>

  {#if data.practice}
    <p class="sim" role="note">
      Real stock prices are not here yet. These are the prices of <a href="/invest">practice investing</a>: made up, and moving like real
      ones. You buy and sell with practice money, to learn how it works.
    </p>
  {/if}

  {#if !data.q}
    <nav class="ad-chips" aria-label="Sectors">
      {#each ['', ...data.sectors] as s (s)}
        <a class="ad-chip" href="/markets/stocks{s ? `?sector=${encodeURIComponent(s)}` : ''}" aria-current={data.sector === s ? 'page' : undefined} data-sveltekit-noscroll>{s || 'All'}</a>
      {/each}
    </nav>
  {/if}

  <section class="list" aria-labelledby="list-h">
    <div class="au-section-head">
      <h2 class="au-section-title" id="list-h">
        {#if data.q}Results for “{data.q}”{:else if data.sector}{data.sector}{:else}Companies and funds{/if}
      </h2>
      {#if data.q}<a class="au-see-all" href="/markets/stocks">All stocks</a>{/if}
    </div>

    {#if data.failed}
      <p class="mk-empty"><strong>Stock prices are not available right now</strong>Please try again in a few minutes.</p>
    {:else if data.rows.length === 0}
      <p class="mk-empty"><strong>No stocks found</strong>Try a company name such as “Apple” or a ticker such as “AAPL”.</p>
    {:else}
      <AssetTable rows={data.rows} caption="Stocks" columns={data.practice ? ['sector', 'kind'] : ['volume']} />
      {#if data.asOf}<p class="mk-note">Close of {tradingDay(data.asOf)}. Day change compared with the close the trading day before.</p>{/if}
    {/if}
  </section>
</div>

<style>
  .sim a {
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .sim {
    max-width: 44rem;
    margin: 0 0 1.75rem;
    padding: 0.9rem 1.1rem;
    border-radius: var(--radius-lg);
    background: var(--ad-band);
    font-size: 0.9375rem;
    line-height: 1.55;
  }

  .list {
    margin-top: 2rem;
  }
</style>
