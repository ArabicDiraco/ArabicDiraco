<script lang="ts">
  import { count, href, lang, t } from '$lib/i18n/stores';
  import Icon from '$lib/components/Icon.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type { SmartSearchPayload } from '../../routes/api/homenet/suggest/+server';

  let value = '';
  let lastHref = '';
  let open = false;
  let loading = false;
  let activeIndex = -1;
  let data: SmartSearchPayload | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let rootEl: HTMLDivElement;

  $: if ($page.url.href !== lastHref) {
    lastHref = $page.url.href;
    value = $page.url.searchParams.get('q') ?? '';
    open = false;
  }

  interface FlatOption {
    href: string;
    label: string;
  }

  $: flatOptions = ((): FlatOption[] => {
    if (!data) return [];
    const list: FlatOption[] = [];
    for (const p of data.properties) list.push({ href: p.href, label: p.title });
    for (const d of data.districts) list.push({ href: d.href, label: d.name });
    for (const a of data.advisors) list.push({ href: a.href, label: a.name });
    for (const pg of data.pages) list.push({ href: pg.href, label: pg.title });
    for (const n of data.news) list.push({ href: n.href, label: n.title });
    return list;
  })();

  $: hasAny =
    !!data &&
    (data.properties.length > 0 ||
      data.districts.length > 0 ||
      data.advisors.length > 0 ||
      data.pages.length > 0 ||
      data.news.length > 0);

  async function fetchSuggestions(q: string) {
    if (controller) controller.abort();
    controller = new AbortController();
    loading = true;
    try {
      const res = await fetch(`/api/homenet/suggest?lang=${$lang}&q=${encodeURIComponent(q)}`, {
        signal: controller.signal
      });
      if (!res.ok) return;
      data = (await res.json()) as SmartSearchPayload;
      activeIndex = -1;
    } catch {
      // ignore aborted requests
    } finally {
      loading = false;
    }
  }

  function scheduleFetch(q: string) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fetchSuggestions(q), 120);
  }

  function onFocus() {
    open = true;
    if (!data || data.query !== value.trim()) {
      fetchSuggestions(value.trim());
    }
  }

  function onInput() {
    open = true;
    scheduleFetch(value.trim());
  }

  function go(target: string) {
    open = false;
    activeIndex = -1;
    goto($href(target));
  }

  function submitForm() {
    if (open && activeIndex >= 0 && flatOptions[activeIndex]) {
      go(flatOptions[activeIndex].href);
      return;
    }
    const trimmed = value.trim();
    open = false;
    goto($href(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : '/'));
  }

  function onKeydown(e: KeyboardEvent) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      open = true;
      fetchSuggestions(value.trim());
      return;
    }
    if (e.key === 'Escape') {
      open = false;
      activeIndex = -1;
      return;
    }
    if (!open || flatOptions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % flatOptions.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + flatOptions.length) % flatOptions.length;
    }
  }

  function onWindowClick(e: MouseEvent) {
    if (rootEl && !rootEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function offsetFor(section: 'properties' | 'districts' | 'advisors' | 'pages' | 'news', idx: number): number {
    if (!data) return -1;
    let offset = 0;
    if (section === 'properties') return idx;
    offset += data.properties.length;
    if (section === 'districts') return offset + idx;
    offset += data.districts.length;
    if (section === 'advisors') return offset + idx;
    offset += data.advisors.length;
    if (section === 'pages') return offset + idx;
    offset += data.pages.length;
    return offset + idx;
  }
</script>

<svelte:window on:click={onWindowClick} />

<div class="ss-root" bind:this={rootEl}>
  <form class="ss-form" role="search" on:submit|preventDefault={submitForm}>
    <span class="ss-icon"><Icon name="search" size={17} /></span>
    <input
      type="search"
      role="combobox"
      aria-controls="homenet-smart-search-list"
      bind:value
      on:focus={onFocus}
      on:input={onInput}
      on:keydown={onKeydown}
      placeholder={$t('Search Dubai districts, villas, 3 bed, mortgage…')}
      aria-label={$t('Search HomeNet Dubai')}
      aria-expanded={open}
      aria-autocomplete="list"
      autocomplete="off"
    />
    {#if value}
      <button
        type="button"
        class="ss-clear"
        aria-label={$t('Clear search')}
        on:click={() => {
          value = '';
          fetchSuggestions('');
        }}
      >
        <Icon name="close" size={14} />
      </button>
    {/if}
  </form>

  {#if open}
    <div id="homenet-smart-search-list" class="ss-panel" role="listbox">
      {#if loading && !data}
        <div class="ss-empty">{$t('Searching Dubai listings…')}</div>
      {:else if !hasAny}
        <div class="ss-empty">
          {$t('No matches for "{q}". Try "Palm Jumeirah", "DIFC", "villa", "rent", or "mortgage".', { q: value })}
        </div>
      {:else if data}
        {#if data.properties.length > 0}
          <div class="ss-group">
            <div class="ss-group-title">{$t(value.trim() ? 'Dubai Properties' : 'Featured in Dubai')}</div>
            {#each data.properties as p, i}
              {@const flatIdx = offsetFor('properties', i)}
              <a
                href={$href(p.href)}
                class="ss-row ss-prop"
                class:active={activeIndex === flatIdx}
                role="option"
                aria-selected={activeIndex === flatIdx}
                on:mouseenter={() => (activeIndex = flatIdx)}
                on:click|preventDefault={() => go(p.href)}
              >
                <img src={p.image} alt="" class="ss-thumb" />
                <div class="ss-meta">
                  <strong>{p.title}</strong>
                  <span>{p.subtitle}</span>
                </div>
                <div class="ss-price">
                  <strong>{p.priceLabel}</strong>
                  <span>{$t(p.purpose === 'rent' ? 'Rent' : 'Buy')}</span>
                </div>
              </a>
            {/each}
          </div>
        {/if}

        {#if data.districts.length > 0}
          <div class="ss-group">
            <div class="ss-group-title">{$t('Dubai Districts')}</div>
            {#each data.districts as d, i}
              {@const flatIdx = offsetFor('districts', i)}
              <a
                href={$href(d.href)}
                class="ss-row"
                class:active={activeIndex === flatIdx}
                role="option"
                aria-selected={activeIndex === flatIdx}
                on:mouseenter={() => (activeIndex = flatIdx)}
                on:click|preventDefault={() => go(d.href)}
              >
                <span class="ss-row-icon"><Icon name="pin" size={17} /></span>
                <div class="ss-meta">
                  <strong>{d.name}</strong>
                  <span>{$t('Dubai')}</span>
                </div>
                <span class="ss-count">{$count('listing', d.count)}</span>
              </a>
            {/each}
          </div>
        {/if}

        {#if data.advisors.length > 0}
          <div class="ss-group">
            <div class="ss-group-title">{$t('Verified Dubai Advisors')}</div>
            {#each data.advisors as a, i}
              {@const flatIdx = offsetFor('advisors', i)}
              <a
                href={$href(a.href)}
                class="ss-row"
                class:active={activeIndex === flatIdx}
                role="option"
                aria-selected={activeIndex === flatIdx}
                on:mouseenter={() => (activeIndex = flatIdx)}
                on:click|preventDefault={() => go(a.href)}
              >
                <img src={a.avatarUrl} alt="" class="ss-avatar" />
                <div class="ss-meta">
                  <strong>{a.name}</strong>
                  <span>{a.role}</span>
                </div>
              </a>
            {/each}
          </div>
        {/if}

        {#if data.pages.length > 0}
          <div class="ss-group">
            <div class="ss-group-title">{$t('Tools & Help')}</div>
            {#each data.pages as pg, i}
              {@const flatIdx = offsetFor('pages', i)}
              <a
                href={$href(pg.href)}
                class="ss-row"
                class:active={activeIndex === flatIdx}
                role="option"
                aria-selected={activeIndex === flatIdx}
                on:mouseenter={() => (activeIndex = flatIdx)}
                on:click|preventDefault={() => go(pg.href)}
              >
                <span class="ss-row-icon"><Icon name="arrow" size={17} /></span>
                <div class="ss-meta">
                  <strong>{pg.title}</strong>
                  <span>{pg.subtitle}</span>
                </div>
              </a>
            {/each}
          </div>
        {/if}

        {#if data.news.length > 0}
          <div class="ss-group">
            <div class="ss-group-title">{$t('Dubai Market Insights')}</div>
            {#each data.news as n, i}
              {@const flatIdx = offsetFor('news', i)}
              <a
                href={$href(n.href)}
                class="ss-row"
                class:active={activeIndex === flatIdx}
                role="option"
                aria-selected={activeIndex === flatIdx}
                on:mouseenter={() => (activeIndex = flatIdx)}
                on:click|preventDefault={() => go(n.href)}
              >
                <div class="ss-meta">
                  <strong>{n.title}</strong>
                  <span>{n.category}</span>
                </div>
              </a>
            {/each}
          </div>
        {/if}

        {#if value.trim()}
          <button type="button" class="ss-footer" on:click={submitForm}>
            {$t('Show all Dubai results for "{q}"', { q: value.trim() })}
          </button>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .ss-root {
    position: relative;
    width: 100%;
  }

  .ss-form {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
  }

  .ss-icon {
    position: absolute;
    inset-inline-start: 0.8rem;
    color: var(--ad-muted);
    pointer-events: none;
  }

  .ss-form input {
    width: 100%;
    height: 2.375rem;
    padding-block: 0;
    padding-inline: 2.3rem 2.1rem;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: var(--ad-fill);
    font-family: var(--font-sans);
    font-size: 0.875rem;
    color: var(--ad-ink);
    outline: none;
    transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
  }

  .ss-form input::placeholder {
    color: var(--ad-muted);
  }

  .ss-form input:focus {
    background: #ffffff;
    border-color: #cfd1d6;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.06);
  }

  .ss-clear {
    position: absolute;
    inset-inline-end: 0.45rem;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--ad-muted);
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .ss-clear:hover {
    background: var(--ad-fill-hover);
    color: var(--ad-ink);
  }

  .ss-panel {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-start: 0;
    inset-inline-end: 0;
    z-index: 60;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 12px;
    box-shadow: var(--shadow-lg);
    max-height: 72vh;
    overflow-y: auto;
  }

  .ss-group {
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--ad-line);
  }

  .ss-group:last-child {
    border-bottom: none;
  }

  .ss-group-title {
    padding: 0.25rem 0.9rem 0.35rem;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ad-muted);
  }

  .ss-row {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.5rem 0.9rem;
    text-decoration: none;
    color: var(--ad-ink);
  }

  .ss-row:hover,
  .ss-row.active {
    background: #f5f9fc;
  }

  .ss-thumb {
    width: 48px;
    height: 36px;
    border-radius: 6px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--ad-fill);
  }

  .ss-avatar {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    object-fit: cover;
    flex-shrink: 0;
  }

  .ss-row-icon {
    color: var(--hn-action);
    flex-shrink: 0;
  }

  .ss-meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .ss-meta strong {
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--ad-ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ss-meta span {
    font-size: 0.76rem;
    color: var(--ad-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ss-price {
    text-align: end;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    font-variant-numeric: tabular-nums;
  }

  .ss-price strong {
    font-size: 0.82rem;
    color: var(--hn-action);
  }

  .ss-price span {
    font-size: 0.72rem;
    color: var(--ad-muted);
  }

  .ss-count {
    font-size: 0.76rem;
    color: var(--ad-muted);
    flex-shrink: 0;
  }

  .ss-empty {
    padding: 1rem 0.95rem;
    font-size: 0.86rem;
    color: var(--ad-muted);
  }

  .ss-footer {
    width: 100%;
    padding: 0.7rem 0.9rem;
    border: 0;
    border-top: 1px solid var(--ad-line);
    background: var(--ad-band);
    color: var(--hn-action);
    font-size: 0.84rem;
    font-weight: 600;
    text-align: start;
    cursor: pointer;
  }

  .ss-footer:hover {
    background: #eef6fb;
  }
</style>
