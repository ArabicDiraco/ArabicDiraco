<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { invalidate } from '$app/navigation';
  import SeoHead from '$components/common/SeoHead.svelte';
  import AssetTable from '$components/markets/AssetTable.svelte';
  import AssetMark from '$components/markets/AssetMark.svelte';
  import Sparkline from '$components/markets/Sparkline.svelte';
  import WatchButton from '$components/markets/WatchButton.svelte';
  import { simInstruments } from '$lib/invest/simMarket';
  import { deviceWatchlist } from '$lib/markets/deviceWatchlist';
  import { amountText, convert, goldGram, ratesTime } from '$lib/markets/currencies';
  import { formatPercent, formatPrice, tradingDay, trend } from '$lib/markets/format';
  import type { BrokerageInstrument } from '@arabicdiraco/sdk';

  export let data;

  interface UnifiedAsset {
    key: string;
    kind: 'crypto' | 'stock';
    watchId: string;
    symbol: string;
    name: string;
    href: string;
    image?: string;
    price: number | null;
    changePercent: number | null;
    sector: string;
    typeLabel: 'Coin' | 'Stock' | 'ETF';
    /** The price is made up, for practising. */
    practice?: boolean;
    watched: boolean;
    halted?: boolean;
  }

  let query = '';
  let filter = 'all';

  $: fx = data.rates
    ? [
        ...[
          ['USD', '1 US dollar'],
          ['EUR', '1 euro'],
          ['GBP', '1 British pound']
        ].map(([code, name]) => ({ name, price: amountText(convert(1, code, 'AED', data.rates!)) })),
        ...([24, 22] as const).map((karat) => ({ name: `1 gram of gold, ${karat} karat`, price: amountText(goldGram(karat, 'AED', data.rates!)) }))
      ]
    : [];

  /** The practice account is there without anything to open first. */
  $: practising = data.signedIn || data.onDevice;
  $: watchlist = data.user ? data.watchlist : $deviceWatchlist.rows;
  $: watchedSet = new Set(data.watchedKeys ?? []);
  let now = 0;
  // Without an API the browser works out the same practice prices itself.
  $: instruments = (data.onDevice && now ? simInstruments(now) : (data.instruments ?? [])) as BrokerageInstrument[];
  $: allCoins = data.allCoins ?? [];

  $: stockAssets = instruments.map<UnifiedAsset>((i) => ({
    key: `stock:${i.id}`,
    kind: 'stock',
    watchId: i.symbol,
    symbol: i.symbol,
    name: i.name,
    href: `/invest/${i.symbol}`,
    price: i.quote?.price ?? null,
    changePercent: i.quote?.changePercent ?? null,
    sector: i.sector ?? 'Equities',
    typeLabel: i.kind === 'etf' ? 'ETF' : 'Stock',
    practice: true,
    watched: watchedSet.has(`stock:${i.symbol}`),
    halted: i.status === 'halted'
  }));

  $: cryptoAssets = allCoins.map<UnifiedAsset>((c) => ({
    key: `crypto:${c.id}`,
    kind: 'crypto',
    watchId: c.id,
    symbol: c.ticker,
    name: c.name,
    href: c.href,
    image: c.image ?? undefined,
    price: c.price,
    changePercent: c.changePercent,
    sector: 'Crypto',
    typeLabel: 'Coin',
    watched: c.watched
  }));

  // Combined unified market list: interleave top crypto and normal stocks/ETFs so both appear together in "All"
  $: unifiedAssets = (() => {
    const out: UnifiedAsset[] = [];
    const max = Math.max(cryptoAssets.length, stockAssets.length);
    for (let idx = 0; idx < max; idx++) {
      if (idx < stockAssets.length) out.push(stockAssets[idx]);
      if (idx < cryptoAssets.length) out.push(cryptoAssets[idx]);
    }
    return out;
  })();

  $: sectors = [...new Set(instruments.map((i) => i.sector).filter((s): s is string => !!s))].sort();
  $: needle = query.trim().toLowerCase();

  $: filteredAssets = unifiedAssets.filter((a) => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'crypto' && a.kind === 'crypto') ||
      (filter === 'stocks' && a.kind === 'stock') ||
      (a.kind === 'stock' && a.sector === filter);
    const matchesQuery =
      !needle ||
      a.symbol.toLowerCase().includes(needle) ||
      a.name.toLowerCase().includes(needle) ||
      a.sector.toLowerCase().includes(needle) ||
      a.typeLabel.toLowerCase().includes(needle);
    return matchesFilter && matchesQuery;
  });

  // Only real prices run along here; practice prices are always marked as such.
  $: tickerItems = [
    ...cryptoAssets.slice(0, 12),
    ...[...data.gainers, ...data.losers].map((q) => ({ key: `real:${q.id}`, symbol: q.ticker, href: q.href, price: q.price, changePercent: q.changePercent }))
  ];
  $: pricedUnified = unifiedAssets.filter((a) => a.changePercent != null && !a.halted);
  $: risingToday = [...pricedUnified].sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0)).slice(0, 4);
  $: fallingToday = [...pricedUnified].sort((a, b) => (a.changePercent ?? 0) - (b.changePercent ?? 0)).slice(0, 4);
  $: updated = instruments.reduce<string | null>((latest, i) => (i.quote && (!latest || i.quote.atUtc > latest) ? i.quote.atUtc : latest), null);

  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  // Refresh simulated practice prices while the page is in view
  let timer: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (data.onDevice) now = Date.now();
      else invalidate('markets:invest');
    }, 20_000);
  });
  onDestroy(() => clearInterval(timer));
</script>

<SeoHead title="Markets — Arabic Diraco" description="Stock indices, top cryptocurrencies, and practice investing for stocks, ETFs and crypto in one place." />

<div class="au-page">
  <header class="au-hero">
    <div>
      <p class="au-hero-small">Stocks and crypto</p>
      <h1 class="au-hero-big">Markets</h1>
    </div>
    <a class="ad-btn ad-btn--auto acct" href="/invest/account">{practising ? 'Your practice account' : 'Open a practice account'}</a>
  </header>

  <!-- index funds -->
  {#if data.indices.length}
    <section aria-labelledby="idx-h">
      <h2 class="sr-only" id="idx-h">US indices</h2>
      <ul class="indices">
        {#each data.indices as q}
          <li>
            <a href="/markets/stocks/{q.symbol}" class="index">
              <span class="index-name">{q.label}</span>
              <span class="index-price">{formatPrice(q.price)}</span>
              <span class="index-change mk-{trend(q.changePercent)}">{formatPercent(q.changePercent)}</span>
              <span class="index-sym">{q.symbol}</span>
            </a>
          </li>
        {/each}
      </ul>
      {#if data.asOf}<p class="mk-note">Index funds and stocks: close of {tradingDay(data.asOf)}, US market.</p>{/if}
    </section>
  {/if}

  <!-- watchlist: a member's own, or what a visitor follows in this browser -->
  {#if data.user || $deviceWatchlist.rows.length}
    <section class="au-section" aria-labelledby="wl-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="wl-h">Your watchlist</h2>
        {#if watchlist.length}<a class="au-see-all" href="/markets/watchlist">See all</a>{/if}
      </div>
      {#if watchlist.length === 0}
        <div class="mk-empty">
          <strong>Your watchlist is empty</strong>
          Tap the star next to a stock or coin to follow it here.
        </div>
      {:else}
        <AssetTable rows={watchlist.slice(0, 6)} caption="Your watchlist" />
      {/if}
    </section>
  {/if}

  <!-- movers (live stocks when configured) -->
  {#if data.stocksOk}
    <section class="au-section" aria-labelledby="mv-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="mv-h">Biggest movers</h2>
        <a class="au-see-all" href="/markets/stocks">All stocks</a>
      </div>
      <div class="movers">
        <div>
          <h3 class="mv-title mk-up">Gainers</h3>
          <AssetTable rows={data.gainers} caption="Biggest gainers" />
        </div>
        <div>
          <h3 class="mv-title mk-down">Losers</h3>
          <AssetTable rows={data.losers} caption="Biggest losers" />
        </div>
      </div>
    </section>
  {/if}

  <!-- Top crypto -->
  <section class="au-section" aria-labelledby="cr-h">
    <div class="au-section-head">
      <h2 class="au-section-title" id="cr-h">Top crypto</h2>
      <a class="au-see-all" href="/markets/crypto">All coins</a>
    </div>
    {#if data.coins.length}
      <ul class="au-strip coins">
        {#each data.coins as c}
          <li>
            <a class="coin" href={c.href}>
              <span class="coin-top">
                <AssetMark kind="crypto" symbol={c.ticker} image={c.image} size={32} />
                <span class="coin-name"><strong>{c.name}</strong><span>{c.ticker}</span></span>
              </span>
              <span class="coin-price">{formatPrice(c.price)}</span>
              <span class="mk-{trend(c.changePercent)} coin-change">{formatPercent(c.changePercent)} <small>24h</small></span>
              {#if c.sparkline?.length}<Sparkline values={c.sparkline} width={180} height={40} />{/if}
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="mk-empty"><strong>Crypto prices are not available right now</strong>Please try again in a few minutes.</p>
    {/if}
  </section>

  <!-- What the dirham is worth, and gold -->
  {#if data.rates}
    <section class="au-section" aria-labelledby="fx-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="fx-h">Currencies and gold</h2>
        <a class="au-see-all" href="/markets/currencies">See all</a>
      </div>
      <a class="fx" href="/markets/currencies" aria-label="Currencies and gold: all prices">
        {#each fx as item (item.name)}
          <span class="fx-item">
            <span class="fx-name">{item.name}</span>
            <strong>{item.price}</strong>
            <span class="fx-cur">AED</span>
          </span>
        {/each}
      </a>
      <p class="mk-note">World market prices from CoinGecko, {ratesTime(data.rates.at)}.</p>
    </section>
  {/if}

  <!-- Unified Invest & Market (Crypto + Normal Market Stocks & ETFs in one) -->
  <section class="au-section" id="invest-market" aria-labelledby="inv-h">
    <div class="au-section-head">
      <div>
        <h2 class="au-section-title" id="inv-h">Coins, stocks and funds</h2>
        {#if updated}<p class="mk-note upd">Practice prices of {time(updated)}</p>{/if}
      </div>
      <a class="au-see-all" href="/invest">Practise investing</a>
    </div>

    <p class="sim" role="note">
      Coins have their real price, from CoinGecko. Stocks and funds marked <span class="type-pill">Practice</span> have a
      made-up price: you buy and sell them with practice money, to learn how it works.
    </p>

    {#if tickerItems.length}
      <section class="ticker" aria-label="Crypto and stock prices">
        <div class="ticker-track">
          {#each [0, 1] as copy}
            <ul aria-hidden={copy === 1 ? 'true' : undefined}>
              {#each tickerItems as item (item.key)}
                <li>
                  <a href={item.href} tabindex={copy === 1 ? -1 : undefined}>
                    <strong>{item.symbol}</strong>
                    <span>{formatPrice(item.price)}</span>
                    <span class="mk-{trend(item.changePercent)}">{formatPercent(item.changePercent)}</span>
                  </a>
                </li>
              {/each}
            </ul>
          {/each}
        </div>
      </section>
    {/if}

    {#if risingToday.length || fallingToday.length}
      <div class="inv-movers">
        {#each [{ title: 'Rising today', list: risingToday }, { title: 'Falling today', list: fallingToday }] as group}
          <section aria-label={group.title}>
            <h3 class="inv-movers-title">{group.title}</h3>
            <ul>
              {#each group.list as item (item.key)}
                <li>
                  <a href={item.href}>
                    <AssetMark kind={item.kind} symbol={item.symbol} image={item.image} size={32} />
                    <span class="mv-name">
                      <strong>{item.symbol} <small class="type-pill">{item.practice ? 'Practice' : item.typeLabel}</small></strong>
                      <span>{item.name}</span>
                    </span>
                    <span class="mv-num">
                      <span>{formatPrice(item.price)}</span>
                      <span class="mk-{trend(item.changePercent)}">{formatPercent(item.changePercent)}</span>
                    </span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {/if}

    <div class="filters">
      <input
        class="search"
        type="search"
        bind:value={query}
        placeholder="Search a coin, stock or fund"
        aria-label="Search a coin, stock or fund"
      />
      <div class="chips" role="radiogroup" aria-label="Market category">
        <button type="button" role="radio" aria-checked={filter === 'all'} on:click={() => (filter = 'all')}>All ({unifiedAssets.length})</button>
        <button type="button" role="radio" aria-checked={filter === 'crypto'} on:click={() => (filter = 'crypto')}>Coins ({cryptoAssets.length})</button>
        <button type="button" role="radio" aria-checked={filter === 'stocks'} on:click={() => (filter = 'stocks')}>Stocks and funds ({stockAssets.length})</button>
        {#each sectors as s}
          <button type="button" role="radio" aria-checked={filter === s} on:click={() => (filter = s)}>{s}</button>
        {/each}
      </div>
    </div>

    {#if !filteredAssets.length}
      <div class="mk-empty">
        <strong>{unifiedAssets.length ? 'Nothing matches' : 'The prices are not available right now'}</strong>
        {unifiedAssets.length ? 'Try another name, or choose All.' : 'Please try again in a few minutes.'}
      </div>
    {:else}
      <div class="wrap">
        <table class="mk-table">
          <caption class="sr-only">Coins with their real price, and practice stocks and funds</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Price</th>
              <th scope="col">24 hours</th>
              <th scope="col" class="mk-hide-sm">Sector</th>
              <th scope="col" class="mk-hide-sm">Kind</th>
              <th scope="col" class="watch-col"><span class="sr-only">Watchlist</span></th>
            </tr>
          </thead>
          <tbody>
            {#each filteredAssets as item (item.key)}
              <tr>
                <td>
                  <a class="mk-asset" href={item.href}>
                    <AssetMark kind={item.kind} symbol={item.symbol} image={item.image} size={36} />
                    <span class="mk-asset-text">
                      <strong>{item.symbol}{#if item.halted} <span class="halt">Halted</span>{/if}</strong>
                      <span>{#if item.practice}<b class="practice">Practice</b> · {/if}{item.name}</span>
                    </span>
                  </a>
                </td>
                <td class="mk-num-strong">{formatPrice(item.price)}</td>
                <td class="mk-{trend(item.changePercent)}">{formatPercent(item.changePercent)}</td>
                <td class="mk-hide-sm muted">{item.sector}</td>
                <td class="mk-hide-sm muted">{item.typeLabel}</td>
                <td class="watch-col">
                  <WatchButton kind={item.kind} symbol={item.watchId} name={item.name} watched={item.watched} compact />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <!-- How practice investing works -->
  <section class="au-section how" aria-labelledby="how-h">
    <h2 class="au-section-title" id="how-h">How practice investing works</h2>
    <ol>
      <li><strong>Practice money</strong><span>A practice account holds simulated US dollars. It is not a bank or brokerage account, and nothing in it can be paid out.</span></li>
      <li><strong>Real order types</strong><span>Market, limit, stop and stop-limit orders, with fees and limits, behave as they would at a broker, so you can learn how they work.</span></li>
      {#if data.onDevice}
        <li><strong>No account needed</strong><span>You start with $10,000 of practice money. What you buy and sell stays in this browser; nobody else can see it.</span></li>
      {:else}
        <li><strong>Every move recorded</strong><span>Cash and shares come from a double-entry ledger, the same way a real brokerage keeps client money.</span></li>
      {/if}
    </ol>
    <p class="soon">
      {practising ? 'Your practice account shows your practice money, holdings and orders.' : 'Sign in with your DIRACO account to open a practice account.'}
      <a href="/invest/account">{practising ? 'Go to your practice account' : 'Get started'}</a>
    </p>
  </section>

  <p class="mk-note disclaimer">Arabic Diraco does not offer real trading, brokerage or investment services. Practice stock prices are simulated; live crypto data is from CoinGecko and is for information only, not investment advice.</p>
</div>

<style>
  .acct {
    flex: none;
    align-self: center;
  }

  .watch-col {
    width: 3rem;
    text-align: right;
  }

  .indices {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .index {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.35rem 0.75rem;
    padding: 1.1rem 1.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
    color: var(--ad-text);
    text-decoration: none;
    font-variant-numeric: tabular-nums;
  }

  .index:hover {
    background: var(--ad-fill-hover);
  }

  .index-name {
    font-weight: 700;
    color: var(--ad-navy);
  }

  .index-sym {
    grid-row: 1;
    grid-column: 2;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  .index-price {
    grid-column: 1 / -1;
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--ad-navy);
  }

  .index-change {
    grid-column: 1 / -1;
    font-weight: 700;
  }

  .movers {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
  }

  .mv-title {
    margin: 0 0 0.5rem;
    font-size: 0.95rem;
  }

  .coins > li {
    flex-basis: 13.5rem;
  }

  .coin {
    display: grid;
    gap: 0.4rem;
    height: 100%;
    padding: 1rem;
    border-radius: 1rem;
    background: var(--ad-band);
    color: var(--ad-text);
    text-decoration: none;
    font-variant-numeric: tabular-nums;
  }

  .coin:hover {
    background: var(--ad-fill-hover);
  }

  .coin-top {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
  }

  .coin-name {
    display: grid;
    min-width: 0;
    line-height: 1.2;
  }

  .coin-name strong {
    color: var(--ad-navy);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .coin-name span {
    font-size: 0.75rem;
    color: var(--ad-muted);
  }

  .coin-price {
    font-size: 1.2rem;
    font-weight: 800;
    color: var(--ad-navy);
  }

  .coin-change {
    font-weight: 700;
    font-size: 0.875rem;
  }

  .coin-change small {
    font-weight: 500;
    color: var(--ad-muted);
  }

  .fx {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 1rem;
    padding: 1.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
    color: var(--ad-text);
    text-decoration: none;
    font-variant-numeric: tabular-nums;
  }

  .fx:hover {
    background: var(--ad-fill-hover);
  }

  .fx-item {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    align-content: space-between;
    gap: 0.25rem 0.375rem;
  }

  .fx-name {
    flex-basis: 100%;
    font-size: 0.875rem;
    line-height: 1.35;
    color: var(--ad-muted);
  }

  .fx-item strong {
    font-size: 1.2rem;
    font-weight: 800;
    color: var(--ad-navy);
  }

  .fx-cur {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  /* Coins and practice stocks together */
  .upd {
    margin: 0.25rem 0 0;
  }

  .sim {
    margin: 0 0 1.5rem;
    padding: 0.9rem 1.1rem;
    border-radius: 1rem;
    background: var(--ad-band);
    font-size: 0.9375rem;
    line-height: 1.55;
    color: var(--ad-text);
  }

  .ticker {
    overflow: hidden;
    margin: 0 0 2rem;
    border-top: 1px solid var(--ad-line);
    border-bottom: 1px solid var(--ad-line);
  }

  .ticker-track {
    display: flex;
    width: max-content;
    animation: slide 60s linear infinite;
  }

  .ticker:hover .ticker-track,
  .ticker:focus-within .ticker-track {
    animation-play-state: paused;
  }

  .ticker ul {
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ticker a {
    display: inline-flex;
    gap: 0.5rem;
    align-items: baseline;
    padding: 0.7rem 1.1rem;
    font-size: 0.875rem;
    color: var(--ad-text);
    text-decoration: none;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .ticker a strong {
    color: var(--ad-navy);
  }

  @keyframes slide {
    to {
      transform: translateX(-50%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ticker {
      overflow-x: auto;
    }

    .ticker-track {
      animation: none;
    }

    .ticker ul[aria-hidden] {
      display: none;
    }
  }

  .inv-movers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem 2.5rem;
    margin-bottom: 1.5rem;
  }

  .inv-movers-title {
    margin: 0 0 0.25rem;
    font-size: 1rem;
    font-weight: 700;
    color: var(--ad-navy);
  }

  .inv-movers ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .inv-movers a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0;
    border-bottom: 1px dashed var(--ad-line);
    color: var(--ad-text);
    text-decoration: none;
  }

  .inv-movers a:hover .mv-name strong {
    text-decoration: underline;
  }

  .mv-name {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .mv-name strong {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--ad-navy);
    font-size: 0.95rem;
  }

  .type-pill {
    padding: 0.05rem 0.45rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-muted);
    font-size: 0.6875rem;
    font-weight: 600;
    text-decoration: none;
  }

  .mv-name span {
    font-size: 0.8125rem;
    color: var(--ad-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mv-num {
    display: grid;
    justify-items: end;
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
  }

  .mv-num span:first-child {
    font-weight: 700;
  }

  .filters {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 1rem 0 1.25rem;
  }

  .search {
    width: 100%;
    max-width: 26rem;
    height: 2.75rem;
    padding: 0 1rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-text);
    font: inherit;
  }

  .search:focus-visible {
    outline: 2px solid var(--ad-sky);
    outline-offset: 1px;
  }

  .chips {
    display: flex;
    gap: 0.5rem;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 0.125rem;
  }

  .chips::-webkit-scrollbar {
    display: none;
  }

  .chips button {
    flex: none;
    height: 2.25rem;
    padding: 0 0.95rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
  }

  .chips button:hover {
    background: var(--ad-fill-hover);
  }

  .chips button[aria-checked='true'] {
    background: var(--ad-navy);
    color: #ffffff;
  }

  .wrap {
    position: relative;
    overflow-x: auto;
  }

  .practice {
    font-weight: 600;
    color: var(--ad-text);
  }

  .muted {
    color: var(--ad-muted);
  }

  .halt {
    margin-left: 0.25rem;
    padding: 0.05rem 0.45rem;
    border-radius: 999px;
    background: var(--ad-band);
    color: var(--ad-muted);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .how ol {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
    margin: 1.25rem 0 0;
    padding: 0;
    list-style: none;
    counter-reset: step;
  }

  .how li {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 1.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
    counter-increment: step;
  }

  .how li::before {
    content: counter(step);
    display: inline-grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 999px;
    background: #ffffff;
    color: var(--ad-navy);
    font-weight: 700;
    font-size: 0.875rem;
  }

  .how li strong {
    color: var(--ad-navy);
  }

  .how li span {
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--ad-text);
  }

  .soon {
    margin: 1rem 0 0;
    color: var(--ad-muted);
    font-size: 0.9375rem;
  }

  .soon a {
    color: var(--ad-palm);
    font-weight: 600;
  }

  .disclaimer {
    margin-top: 3rem;
  }

  @media (max-width: 900px) {
    .indices {
      grid-template-columns: none;
      grid-auto-flow: column;
      grid-auto-columns: 11.5rem;
      gap: 0.75rem;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter) 0.25rem;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding-inline: var(--gutter);
      scrollbar-width: none;
    }

    .indices::-webkit-scrollbar {
      display: none;
    }

    .indices > li {
      scroll-snap-align: start;
    }

    .index-name {
      white-space: nowrap;
    }

    .movers {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 760px) {
    .inv-movers,
    .how ol {
      grid-template-columns: minmax(0, 1fr);
    }

    .fx {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      margin-inline: calc(-1 * var(--gutter));
      padding: 0.25rem var(--gutter);
      border-radius: 0;
    }

    .fx-item {
      flex-wrap: nowrap;
      padding: 0.75rem 0;
    }

    .fx-item + .fx-item {
      border-top: 1px solid var(--ad-line);
    }

    .fx-name {
      flex: 1;
      font-size: 0.9375rem;
      color: var(--ad-text);
    }

    .fx-item strong {
      font-size: 1.0625rem;
    }
  }
</style>
