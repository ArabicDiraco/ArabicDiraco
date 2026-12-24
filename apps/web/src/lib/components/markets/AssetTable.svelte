<script lang="ts">
  import AssetMark from './AssetMark.svelte';
  import Sparkline from './Sparkline.svelte';
  import WatchButton from './WatchButton.svelte';
  import { formatCompact, formatPercent, formatPrice, trend } from '$lib/markets/format';
  import type { AssetRow } from '$lib/markets/types';

  type Column = 'cap' | 'week' | 'spark' | 'volume' | 'sector' | 'kind';

  export let rows: AssetRow[];
  export let caption: string;
  /** Extra columns on a wide screen: market cap, 7-day change, 7-day line, volume, sector, and what kind of thing it is. */
  export let columns: Column[] = [];
  export let ranked = false;

  $: has = (c: Column) => columns.includes(c);
  /** Coins trade all day and night; stocks are compared with the close of the day before. */
  $: since = rows.every((r) => r.kind === 'crypto') ? '24 hours' : 'Day';
</script>

<div class="wrap">
  <table class="mk-table">
    <caption class="sr-only">{caption}</caption>
    <thead>
      <tr>
        <th scope="col">Name</th>
        <th scope="col" class="price">Price</th>
        <!-- On a phone the change stands under the price. -->
        <th scope="col" class="change mk-hide-sm">{since}</th>
        {#if has('week')}<th scope="col" class="change mk-hide-sm">7 days</th>{/if}
        {#if has('cap')}<th scope="col" class="cap wide">Market cap</th>{/if}
        {#if has('volume')}<th scope="col" class="cap mk-hide-sm">Volume</th>{/if}
        {#if has('sector')}<th scope="col" class="sector mk-hide-sm">Sector</th>{/if}
        {#if has('kind')}<th scope="col" class="kind wide">Kind</th>{/if}
        {#if has('spark')}<th scope="col" class="spark wide">Last 7 days</th>{/if}
        <th scope="col" class="star"><span class="sr-only">Watchlist</span></th>
      </tr>
    </thead>
    <tbody>
      {#each rows as r, i (r.kind + r.id)}
        <tr>
          <td>
            <a class="mk-asset" href={r.href}>
              {#if ranked}<span class="rank">{i + 1}</span>{/if}
              <AssetMark kind={r.kind} symbol={r.ticker} image={r.image} size={36} />
              <span class="mk-asset-text">
                <strong class="top">
                  <b>{r.kind === 'stock' ? r.ticker : r.name}</b>
                  {#if r.practice}<small class="mk-tag">Practice</small>{/if}
                  {#if r.halted}<small class="mk-tag">Halted</small>{/if}
                </strong>
                <span>{r.kind === 'stock' ? r.name : r.ticker}</span>
              </span>
            </a>
          </td>
          <td class="mk-num-strong price">
            {formatPrice(r.price)}
            <span class="under mk-{trend(r.changePercent)}">{formatPercent(r.changePercent)}</span>
          </td>
          <td class="mk-hide-sm mk-{trend(r.changePercent)}">{formatPercent(r.changePercent)}</td>
          {#if has('week')}<td class="mk-hide-sm mk-{trend(r.change7d)}">{formatPercent(r.change7d)}</td>{/if}
          {#if has('cap')}<td class="wide">{formatCompact(r.marketCap)}</td>{/if}
          {#if has('volume')}<td class="mk-hide-sm">{formatCompact(r.volume, false)}</td>{/if}
          {#if has('sector')}<td class="mk-hide-sm muted">{r.sector ?? '–'}</td>{/if}
          {#if has('kind')}<td class="wide muted">{r.label ?? '–'}</td>{/if}
          {#if has('spark')}<td class="wide spark">{#if r.sparkline?.length}<Sparkline values={r.sparkline} />{/if}</td>{/if}
          <td class="star"><WatchButton kind={r.kind} symbol={r.id} name={r.name} watched={r.watched} compact /></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .wrap {
    position: relative;
  }

  /* The name takes what the other columns leave, so a long one never pushes the star off the side. */
  .mk-table {
    table-layout: fixed;
  }

  .price {
    width: 8.5rem;
  }

  .change {
    width: 6rem;
  }

  .cap {
    width: 7rem;
  }

  .sector {
    width: 9.5rem;
  }

  .kind {
    width: 5rem;
  }

  .spark {
    width: 9.5rem;
  }

  .spark :global(svg) {
    margin-left: auto;
  }

  .mk-table .star {
    width: 2.75rem;
    padding-right: 0;
    padding-left: 0;
  }

  .mk-asset-text span {
    max-width: none;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.4rem;
    min-width: 0;
  }

  .top b {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: inherit;
  }

  .rank {
    width: 1.5rem;
    flex: none;
    font-size: 0.8125rem;
    color: var(--ad-muted);
    text-align: right;
  }

  .muted {
    color: var(--ad-muted);
  }

  .under {
    display: none;
  }

  @media (max-width: 960px) {
    .wide {
      display: none;
    }
  }

  /* Phones: name, price with the change under it, and the star. */
  @media (max-width: 720px) {
    .price {
      width: 7.25rem;
    }

    .rank {
      width: 1.25rem;
    }

    .under {
      display: block;
      margin-top: 0.125rem;
      font-size: 0.8125rem;
      font-weight: 600;
    }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
