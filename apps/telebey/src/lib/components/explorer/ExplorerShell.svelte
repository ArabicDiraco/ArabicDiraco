<script lang="ts">
  import { page } from '$app/stores';
  import type { ExplorerStatus } from '$lib/server/chatscan';
  import { EXPLORER_BASE } from './explorerFormat';

  export let status: ExplorerStatus | undefined = undefined;
  export let title: string;
  export let subtitle = '';
  export let searchValue = '';
  export let breadcrumbs: { label: string; href?: string }[] = [];
  export let compact = false;
  export let liveConnected = false;

  $: void status, breadcrumbs, liveConnected;

  const tabs = [
    { label: 'Overview', href: EXPLORER_BASE, exact: true },
    { label: 'Blocks', href: `${EXPLORER_BASE}/blocks`, exact: false },
    { label: 'Search', href: `${EXPLORER_BASE}/search`, exact: false },
    { label: 'Privacy & X11', href: `${EXPLORER_BASE}/privacy`, exact: false }
  ];

  $: currentPath = $page.url.pathname.replace(/\/+$/, '') || '/';

  function isTabActive(href: string, exact: boolean): boolean {
    if (exact) return currentPath === href;
    return currentPath === href || currentPath.startsWith(`${href}/`);
  }
</script>

<section class="ex-hero" class:ex-hero--compact={compact}>
  <div class="tb-container">
    <div class="ex-hero-grid">
      <div class="ex-hero-copy">
        <h1 class:ex-h1-compact={compact}>{title}</h1>
        {#if subtitle}
          <p class="ex-subtitle">{subtitle}</p>
        {/if}
      </div>

      <form class="ex-search" action="{EXPLORER_BASE}/search" method="get" role="search">
        <label class="sr-only" for="tb-explorer-search">Search TeleChain Explorer</label>
        <div class="ex-search-box">
          <svg class="ex-search-ico" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id="tb-explorer-search"
            name="q"
            type="search"
            value={searchValue}
            autocomplete="off"
            spellcheck="false"
            placeholder="Search by hash/ID, record hash, block height, or channel…"
          />
          <button type="submit" class="ex-search-btn">Search</button>
        </div>
      </form>
    </div>

    <div class="ex-subnav-row">
      <nav class="ex-tabs" aria-label="Explorer sections">
        {#each tabs as tab}
          <a href={tab.href} class="ex-tab" class:ex-tab--active={isTabActive(tab.href, tab.exact)}>
            {tab.label}
          </a>
        {/each}
      </nav>

      <div class="ex-quick-links">
        <a href="{EXPLORER_BASE}/api/v1/status" target="_blank" rel="noopener noreferrer" class="ex-api-link">
          JSON API
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </a>
      </div>
    </div>
  </div>
</section>

<style>
  .ex-hero {
    background: #ffffff;
    border-bottom: 0;
    padding-top: clamp(1.75rem, 3.8vw, 2.75rem);
    padding-bottom: 0;
  }

  .ex-hero--compact {
    padding-top: clamp(1.35rem, 2.8vw, 2rem);
  }

  .ex-hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 32rem);
    gap: 1.5rem 2.25rem;
    align-items: end;
    padding-bottom: clamp(1.4rem, 3vw, 2rem);
  }

  .ex-hero-copy h1 {
    font-size: clamp(2rem, 4.2vw, 3.1rem);
    line-height: 1.04;
    letter-spacing: -0.025em;
    color: var(--ink);
  }

  .ex-hero-copy h1.ex-h1-compact {
    font-size: clamp(1.7rem, 3.2vw, 2.35rem);
  }

  .ex-subtitle {
    margin-top: 0.65rem;
    max-width: 38rem;
    font-size: 1.04rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .ex-search {
    width: 100%;
  }

  .ex-search-box {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0.38rem 0.35rem 0.95rem;
    background: #ffffff;
    border: 1.5px solid #cbd7e6;
    border-radius: 14px;
    transition: border-color 140ms ease;
  }

  .ex-search-box:focus-within {
    border-color: var(--deep);
  }

  .ex-search-ico {
    flex: none;
    color: var(--muted);
  }

  .ex-search-box input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    padding: 0.55rem 0.25rem;
    font-size: 0.98rem;
    color: var(--ink);
    outline: none;
  }

  .ex-search-box input::placeholder {
    color: #7c8ca3;
  }

  .ex-search-btn {
    flex: none;
    min-height: 2.65rem;
    padding: 0 1.2rem;
    border: 0;
    border-radius: 10px;
    background: var(--ink);
    color: #ffffff;
    font-weight: 700;
    font-size: 0.95rem;
    transition: background-color 140ms ease;
  }

  .ex-search-btn:hover {
    background: #1f365c;
  }

  .ex-subnav-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    border-top: 0;
  }

  .ex-tabs {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .ex-tabs::-webkit-scrollbar {
    display: none;
  }

  .ex-tab {
    position: relative;
    flex: none;
    padding: 0.88rem 1rem;
    font-weight: 700;
    font-size: 0.96rem;
    color: var(--muted);
    white-space: nowrap;
    transition: color 130ms ease;
  }

  .ex-tab:hover {
    color: var(--ink);
  }

  .ex-tab--active {
    color: var(--ink);
  }

  .ex-tab--active::after {
    content: '';
    position: absolute;
    inset-inline: 0.65rem;
    bottom: 0;
    height: 2.5px;
    border-radius: 99px 99px 0 0;
    background: var(--blue);
  }

  .ex-quick-links {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex: none;
  }

  .ex-api-link {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.35rem 0.75rem;
    border-radius: 8px;
    background: var(--pale);
    color: var(--deep);
    font-size: 0.86rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .ex-api-link:hover {
    background: #d8ecfd;
    color: var(--ink);
  }

  @media (max-width: 920px) {
    .ex-hero-grid {
      grid-template-columns: 1fr;
      gap: 1.15rem;
    }
  }

  @media (max-width: 640px) {
    .ex-search-box {
      padding-left: 0.75rem;
    }
    .ex-search-btn {
      padding: 0 0.95rem;
    }
    .ex-tab {
      padding: 0.8rem 0.75rem;
      font-size: 0.92rem;
    }
    .ex-quick-links {
      display: none;
    }
  }
</style>
