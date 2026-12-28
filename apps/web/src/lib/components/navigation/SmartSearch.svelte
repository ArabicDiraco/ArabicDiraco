<script lang="ts">
  /**
   * The one search box of the site. While you type it suggests coins and stocks (logo,
   * name, price, change), homes, stories, things to read, hear and watch, meetings and sections;
   * Enter on nothing selected opens the full results page. Keyboard: ↑ ↓ to move, Enter to open, Esc to close.
   */
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onDestroy } from 'svelte';
  import AssetMark from '$components/markets/AssetMark.svelte';
  import { formatPercent, formatPrice, trend } from '$lib/markets/format';
  import { shortDate } from '$lib/news/articleView';
  import { small } from '$lib/pictures';
  import { EMPTY_SUGGESTIONS, closeness, type Suggestions } from '$lib/search/types';

  let value = $page.url.pathname === '/search' ? ($page.url.searchParams.get('q') ?? '') : '';
  let results: Suggestions = EMPTY_SUGGESTIONS;
  let open = false;
  let loading = false;
  let active = -1;
  let input: HTMLInputElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const uid = 'ss-' + Math.random().toString(36).slice(2, 8);

  // keep the box in step with the results page on real route changes only (not on every keystroke)
  let lastHref = '';
  $: if ($page.url.href !== lastHref) {
    lastHref = $page.url.href;
    open = false;
    if ($page.url.pathname === '/search') value = $page.url.searchParams.get('q') ?? '';
  }

  /** What there is, in groups; the arrow keys go through all of them, and end at "Search everything". */
  $: groups = [
    { name: 'Markets', kind: 'asset' as const, rows: results.assets },
    { name: 'Homes', kind: 'home' as const, rows: results.properties },
    { name: 'News', kind: 'story' as const, rows: results.stories },
    { name: 'Read, listen and watch', kind: 'media' as const, rows: results.media },
    { name: 'Meetings', kind: 'meeting' as const, rows: results.meetings },
    { name: 'Go to', kind: 'page' as const, rows: results.pages }
  ].filter((g) => g.rows.length);
  // Someone who types the name of a page wants to go there.
  $: if (results.pages.some((p) => closeness(results.q, p.label) >= 3)) groups = [groups[groups.length - 1], ...groups.slice(0, -1)];
  $: starts = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.rows.length, 0));
  $: allIndex = groups.reduce((n, g) => n + g.rows.length, 0);
  $: options = [...groups.flatMap((g) => g.rows.map((r) => r.href)), ...(value.trim() ? [`/search?q=${encodeURIComponent(value.trim())}`] : [])];
  $: showPanel = open && value.trim().length > 0 && (groups.length > 0 || !loading);

  const ICONS: Record<string, string> = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    story: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 9h8M8 13h8M8 17h5',
    meeting: 'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3 10h18M8 3v4M16 3v4',
    page: 'M5 12h14M13 6l6 6-6 6',
    Book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12',
    Radio: 'M4 9h16v11H4zM7 9l10-5M8 14.5a1.5 1.5 0 1 0 .01 0M13 13h4M13 16.5h4',
    TV: 'M4 6h16v11H4zM8 21h8M12 17v4',
    Podcast: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
    Recording: 'M4 14a8 8 0 0 1 16 0v4a2 2 0 0 1-2 2h-1v-6h3M4 14v4a2 2 0 0 0 2 2h1v-6H4'
  };
  ICONS.Episode = ICONS.Podcast;
  const NAMES = { Book: 'Book', Podcast: 'Podcast', Episode: 'Episode', Recording: 'Audio', Radio: 'Radio', TV: 'Live TV' };

  function fmtHomePrice(price: number, currency: string, period: string) {
    const n = price.toLocaleString('en-US', { style: 'currency', currency: currency || 'AED', maximumFractionDigits: 0 });
    return period === 'month' ? `${n}/mo` : period === 'year' ? `${n}/yr` : n;
  }

  function schedule() {
    active = -1;
    open = true;
    clearTimeout(timer);
    const q = value.trim();
    if (!q) {
      controller?.abort();
      results = EMPTY_SUGGESTIONS;
      loading = false;
      return;
    }
    loading = true;
    timer = setTimeout(() => load(q), 180);
  }

  async function load(q: string) {
    controller?.abort();
    controller = new AbortController();
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Suggestions;
      if (data.q === value.trim().slice(0, 60)) results = data;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      results = { ...EMPTY_SUGGESTIONS, q };
    }
    loading = false;
  }

  function follow(href: string | undefined) {
    if (!href) return;
    open = false;
    input?.blur();
    goto(href);
  }

  /** Another tab stays another tab. */
  function click(e: MouseEvent, i: number) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    follow(options[i]);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!options.length) return;
      e.preventDefault();
      open = true;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + options.length + 1) % (options.length + 1);
      if (active === options.length) active = -1;
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        open = false;
        active = -1;
      } else {
        input.blur();
      }
    } else if (e.key === 'Enter' && active >= 0 && showPanel) {
      e.preventDefault();
      follow(options[active]);
    }
  }

  function onSubmit(e: SubmitEvent) {
    const q = value.trim();
    if (!q) {
      e.preventDefault();
      return;
    }
    // a ticker typed exactly ("btc", "AAPL") goes straight to its page
    const exact = results.q === q.slice(0, 60) && results.assets.find((a) => a.symbol.toLowerCase() === q.toLowerCase());
    e.preventDefault();
    open = false;
    input.blur();
    goto(exact ? exact.href : `/search?q=${encodeURIComponent(q)}`);
  }

  function optId(i: number) {
    return `${uid}-o${i}`;
  }

  function closeLater() {
    // let a click on an option land first
    setTimeout(() => (open = false), 150);
  }

  onDestroy(() => {
    clearTimeout(timer);
    controller?.abort();
  });
</script>

<form class="ss" action="/search" method="GET" role="search" on:submit={onSubmit}>
  <svg class="ss-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.2" y2="16.2" /></svg>
  <input
    bind:this={input}
    bind:value
    type="search"
    name="q"
    autocomplete="off"
    spellcheck="false"
    placeholder="Search news, prices, radio, books"
    aria-label="Search"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={showPanel}
    aria-controls="{uid}-list"
    aria-activedescendant={active >= 0 && showPanel ? optId(active) : undefined}
    on:input={schedule}
    on:focus={() => value.trim() && (open = true)}
    on:blur={closeLater}
    on:keydown={onKey}
  />
  {#if loading && open && value.trim()}<span class="ss-spin" aria-hidden="true"></span>{/if}

  {#if showPanel}
    <div class="ss-panel" id="{uid}-list" role="listbox" aria-label="Suggestions">
      {#each groups as g, n (g.name)}
        <p class="ss-head" role="presentation">{g.name}</p>
        {#each g.rows as row, j (row.href)}
          {@const i = starts[n] + j}
          <a id={optId(i)} role="option" aria-selected={active === i} class="ss-row" class:active={active === i} href={row.href} on:mousedown|preventDefault on:click={(e) => click(e, i)} on:mousemove={() => (active = i)}>
            {#if 'symbol' in row}
              <AssetMark symbol={row.symbol} kind={row.kind} image={row.image} size={36} />
              <span class="ss-main">
                <span class="ss-title">{row.name}</span>
                <span class="ss-sub">{row.symbol} · {row.kind === 'crypto' ? 'Coin' : 'Stock'}</span>
              </span>
              {#if row.price !== null}
                <span class="ss-price">
                  <strong>{formatPrice(row.price)}</strong>
                  {#if row.changePercent !== null}<span class="mk-{trend(row.changePercent)}">{formatPercent(row.changePercent)}</span>{/if}
                </span>
              {/if}
            {:else}
              <span class="ss-thumb" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={ICONS['by' in row ? row.kind : g.kind]} /></svg>
                {#if 'image' in row && row.image}<img src={small(row.image, 96)} alt="" loading="lazy" on:error={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')} />{/if}
              </span>
              {#if 'purpose' in row}
                <span class="ss-main">
                  <span class="ss-title">{row.title}</span>
                  <span class="ss-sub">{row.purpose === 'rent' ? 'For rent' : 'For sale'} · {row.neighborhood || row.city}{#if row.bedrooms > 0}&nbsp;· {row.bedrooms} {row.bedrooms === 1 ? 'bedroom' : 'bedrooms'}{/if}</span>
                </span>
                <span class="ss-price"><strong>{fmtHomePrice(row.price, row.currency, row.pricePeriod)}</strong></span>
              {:else if 'source' in row}
                <span class="ss-main">
                  <span class="ss-title two">{row.title}</span>
                  <span class="ss-sub">{row.source} · {shortDate(row.date)}</span>
                </span>
              {:else if 'by' in row}
                <span class="ss-main">
                  <span class="ss-title"><bdi>{row.title}</bdi></span>
                  <span class="ss-sub">{NAMES[row.kind]}{#if row.by}&nbsp;· <bdi>{row.by}</bdi>{/if}</span>
                </span>
              {:else if 'place' in row}
                <span class="ss-main">
                  <span class="ss-title">{row.name}</span>
                  <span class="ss-sub">{row.date} · {row.place}</span>
                </span>
              {:else}
                <span class="ss-main">
                  <span class="ss-title">{row.label}</span>
                  <span class="ss-sub">{row.hint}</span>
                </span>
              {/if}
            {/if}
          </a>
        {/each}
      {/each}

      {#if !groups.length && !loading}
        <p class="ss-none">Nothing by that name. Search everything to look further.</p>
      {/if}

      <a id={optId(allIndex)} role="option" aria-selected={active === allIndex} class="ss-all" class:active={active === allIndex} href="/search?q={encodeURIComponent(value.trim())}" on:mousedown|preventDefault on:click={(e) => click(e, allIndex)} on:mousemove={() => (active = allIndex)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.2" y2="16.2" /></svg>
        Search everything for “{value.trim()}”
      </a>
    </div>
  {/if}
</form>

<style>
  .ss {
    position: relative;
    width: 100%;
    display: flex;
    align-items: center;
  }

  .ss-icon {
    position: absolute;
    left: 0.875rem;
    width: 1.125rem;
    height: 1.125rem;
    color: var(--ad-muted);
    pointer-events: none;
  }

  input {
    width: 100%;
    height: 2.75rem;
    padding: 0 2.5rem 0 2.625rem;
    border: 1px solid transparent;
    border-radius: 12px;
    background: var(--ad-fill);
    color: var(--ad-text);
    font: inherit;
    font-size: 0.9375rem;
    text-overflow: ellipsis;
    appearance: none;
    -webkit-appearance: none;
  }

  input::placeholder {
    color: var(--ad-muted);
  }

  input:focus {
    outline: none;
    background: #ffffff;
    border-color: #cfd1d6;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.06);
  }

  input::-webkit-search-decoration,
  input::-webkit-search-cancel-button {
    -webkit-appearance: none;
  }

  .ss-spin {
    position: absolute;
    right: 0.875rem;
    width: 1rem;
    height: 1rem;
    border: 2px solid var(--ad-line, #dfe3e8);
    border-top-color: var(--ad-navy);
    border-radius: 50%;
    animation: ss-spin 0.7s linear infinite;
  }

  @keyframes ss-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .ss-panel {
    position: absolute;
    top: calc(100% + 0.5rem);
    left: 0;
    right: 0;
    z-index: 60;
    max-height: min(32rem, calc(100dvh - 9rem));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0.5rem;
    border-radius: 1rem;
    background: #ffffff;
    box-shadow: 0 18px 48px rgba(16, 18, 24, 0.18), 0 2px 6px rgba(16, 18, 24, 0.08);
  }

  .ss-head {
    margin: 0.5rem 0.625rem 0.25rem;
    font-size: 0.6875rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ad-muted);
  }

  .ss-row,
  .ss-all {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.625rem;
    border-radius: 0.75rem;
    color: var(--ad-navy);
    text-decoration: none;
  }

  .ss-row.active,
  .ss-all.active {
    background: var(--ad-band, #f1f3f5);
  }

  .ss-main {
    flex: 1;
    min-width: 0;
    display: grid;
  }

  .ss-title {
    font-weight: 600;
    font-size: 0.9375rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ss-title.two {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    line-height: 1.3;
  }

  .ss-sub {
    font-size: 0.8125rem;
    color: var(--ad-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ss-price {
    flex: none;
    display: grid;
    justify-items: end;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }

  .ss-price strong {
    font-size: 0.9375rem;
    color: var(--ad-navy);
  }

  .ss-thumb {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 0.625rem;
    background: var(--ad-band, #f1f3f5);
    color: var(--ad-navy);
    overflow: hidden;
  }

  .ss-thumb {
    position: relative;
  }

  .ss-thumb img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .ss-thumb svg {
    width: 1.125rem;
    height: 1.125rem;
  }

  .ss-none {
    margin: 0.5rem 0.625rem;
    color: var(--ad-muted);
    font-size: 0.875rem;
  }

  .ss-all {
    margin-top: 0.25rem;
    font-weight: 600;
    font-size: 0.875rem;
  }

  .ss-all svg {
    width: 1rem;
    height: 1rem;
    flex: none;
    margin: 0 0.625rem;
    color: var(--ad-muted);
  }
</style>
