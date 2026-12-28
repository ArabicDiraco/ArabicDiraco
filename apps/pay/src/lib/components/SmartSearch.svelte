<script lang="ts">
  /**
   * The search box of Diraco Pay: the main site's SmartSearch (apps/web), with Pay results.
   * While you type it suggests your receipts, Help answers and pages; Enter on nothing
   * selected opens the full results page. Keyboard: ↑ ↓ to move, Enter to open, Esc to close.
   */
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onDestroy } from 'svelte';
  import { formatMoney } from '$lib/payment';
  import { EMPTY_SUGGESTIONS, type Suggestions } from '$lib/search';

  let value = $page.url.pathname === '/search' ? ($page.url.searchParams.get('q') ?? '') : '';
  let results: Suggestions = EMPTY_SUGGESTIONS;
  let open = false;
  let loading = false;
  let active = -1;
  let input: HTMLInputElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const uid = 'ss-' + Math.random().toString(36).slice(2, 8);

  // keep the box in step with the results page, and close the list after any navigation
  $: if ($page.url) {
    open = false;
    if ($page.url.pathname === '/search') value = $page.url.searchParams.get('q') ?? value;
  }

  $: options = [
    ...results.payments.map((p) => p.href),
    ...results.help.map((h) => h.href),
    ...results.pages.map((p) => p.href),
    ...(value.trim() ? [`/search?q=${encodeURIComponent(value.trim())}`] : [])
  ];
  $: helpStart = results.payments.length;
  $: pageStart = helpStart + results.help.length;
  $: allIndex = pageStart + results.pages.length;
  $: hasAny = results.payments.length + results.help.length + results.pages.length > 0;
  $: showPanel = open && value.trim().length > 0 && (hasAny || !loading);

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
      if (data.q === value.trim().slice(0, 80)) results = data;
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
    e.preventDefault();
    if (!q) return;
    // a receipt number typed exactly ("DP-7D2E311DAE") goes straight to the receipt
    const exact = results.q === q.slice(0, 80) && results.payments.find((p) => p.id.toLowerCase() === q.toLowerCase());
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
    maxlength="80"
    autocomplete="off"
    spellcheck="false"
    placeholder="Search invoice, receipt or question…"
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
      {#if results.payments.length}
        <p class="ss-head" role="presentation">Your payments</p>
        {#each results.payments as p, i (p.id)}
          <a id={optId(i)} role="option" aria-selected={active === i} class="ss-row" class:active={active === i} href={p.href} on:mousedown|preventDefault on:click|preventDefault={() => follow(options[i])} on:mousemove={() => (active = i)}>
            <span class="ss-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg></span>
            <span class="ss-main">
              <span class="ss-title">{p.reference}</span>
              <span class="ss-sub">{p.id}</span>
            </span>
            <span class="ss-price"><strong>{formatMoney(p.amount, p.currency)}</strong></span>
          </a>
        {/each}
      {/if}

      {#if results.help.length}
        <p class="ss-head" role="presentation">Help</p>
        {#each results.help as h, j (h.href)}
          {@const i = helpStart + j}
          <a id={optId(i)} role="option" aria-selected={active === i} class="ss-row" class:active={active === i} href={h.href} on:mousedown|preventDefault on:click|preventDefault={() => follow(options[i])} on:mousemove={() => (active = i)}>
            <span class="ss-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14" /><path d="M12 17.5h.01" /></svg></span>
            <span class="ss-main">
              <span class="ss-title two">{h.label}</span>
              <span class="ss-sub">{h.hint}</span>
            </span>
          </a>
        {/each}
      {/if}

      {#if results.pages.length}
        <p class="ss-head" role="presentation">Go to</p>
        {#each results.pages as p, j (p.href)}
          {@const i = pageStart + j}
          <a id={optId(i)} role="option" aria-selected={active === i} class="ss-row" class:active={active === i} href={p.href} on:mousedown|preventDefault on:click|preventDefault={() => follow(options[i])} on:mousemove={() => (active = i)}>
            <span class="ss-thumb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
            <span class="ss-main">
              <span class="ss-title">{p.label}</span>
              <span class="ss-sub">{p.hint}</span>
            </span>
          </a>
        {/each}
      {/if}

      {#if !hasAny && !loading}
        <p class="ss-none">No quick matches</p>
      {/if}

      <a id={optId(allIndex)} role="option" aria-selected={active === allIndex} class="ss-all" class:active={active === allIndex} href="/search?q={encodeURIComponent(value.trim())}" on:mousedown|preventDefault on:click|preventDefault={() => follow(options[allIndex])} on:mousemove={() => (active = allIndex)}>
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
    border-radius: 0.375rem;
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
    border-color: var(--ad-palm);
    border-color: var(--ad-ink);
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
    border: 1px solid var(--ad-border);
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
    background: var(--ad-fill);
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
    background: var(--ad-fill);
    color: var(--ad-navy);
    overflow: hidden;
  }

  .ss-thumb {
    position: relative;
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
