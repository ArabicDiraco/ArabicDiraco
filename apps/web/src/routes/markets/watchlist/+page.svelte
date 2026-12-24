<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import AssetTable from '$components/markets/AssetTable.svelte';
  import { deviceWatchlist } from '$lib/markets/deviceWatchlist';

  export let data;

  $: stocks = data.onDevice ? $deviceWatchlist.rows.filter((r) => r.kind === 'stock') : data.stocks;
  $: coins = data.onDevice ? $deviceWatchlist.rows.filter((r) => r.kind === 'crypto') : data.coins;
  $: loading = data.onDevice && $deviceWatchlist.state === 'loading';
</script>

<SeoHead title="Your watchlist — Markets — Arabic Diraco" description="The stocks and coins you follow." />

<div class="au-page">
  <a class="ad-back" href="/markets">Markets</a>

  <header class="au-hero">
    <div>
      <p class="au-hero-small">The stocks and coins you follow</p>
      <h1 class="au-hero-big">Watchlist</h1>
    </div>
  </header>

  {#if !data.available}
    <p class="mk-empty"><strong>The watchlist is not available right now</strong>Please try again later.</p>
  {:else if loading}
    <p class="mk-note" role="status">Loading the stocks and coins you follow…</p>
    <noscript><p class="mk-empty">Your watchlist is kept in your browser, so this page needs JavaScript.</p></noscript>
  {:else if stocks.length === 0 && coins.length === 0}
    <div class="mk-empty">
      <strong>Your watchlist is empty</strong>
      Tap the star next to a <a href="/markets/stocks">stock</a> or a <a href="/markets/crypto">coin</a> to follow it here.
    </div>
  {:else}
    {#if data.onDevice && $deviceWatchlist.state === 'failed'}
      <p class="ad-alert ad-alert--error" role="alert">The prices could not be loaded right now. Please try again in a few minutes.</p>
    {/if}
    {#if stocks.length}
      <section aria-labelledby="ws-h">
        <div class="au-section-head"><h2 class="au-section-title" id="ws-h">Stocks</h2></div>
        <AssetTable rows={stocks} caption="Stocks you follow" columns={stocks.some((r) => r.practice) ? ['sector'] : ['volume']} />
      </section>
    {/if}
    {#if coins.length}
      <section class="au-section" aria-labelledby="wc-h">
        <div class="au-section-head"><h2 class="au-section-title" id="wc-h">Crypto</h2></div>
        <AssetTable rows={coins} caption="Coins you follow" columns={['week', 'cap', 'spark']} />
      </section>
    {/if}
    <p class="mk-note">
      Tap a star to remove it. {#if coins.length}The prices of coins are real and a few minutes old at most.{/if}
      {#if stocks.some((r) => r.practice)}
        A price marked Practice is made up, to <a href="/invest">practise investing</a>.
      {:else if stocks.length}
        Stocks have the close of the last trading day.
      {/if}
    </p>
  {/if}
  {#if data.onDevice && !loading}<p class="mk-note">Your watchlist is kept in this browser only.</p>{/if}
</div>
