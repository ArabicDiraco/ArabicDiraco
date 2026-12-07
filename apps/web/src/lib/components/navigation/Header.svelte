<script lang="ts">
  import { page } from '$app/stores';
  import { themeStore } from '$lib/stores/theme';
  import type { UserProfile } from '@arabicdiraco/sdk';

  export let user: UserProfile | null = null;
  export let unreadCount: number = 0;

  let searchQuery = '';
  let isUserMenuOpen = false;
  let isAboutOpen = false;
  let isResourcesOpen = false;
  let isMobileMenuOpen = false;

  const channels = [
    { label: 'Podcasts', href: '/podcasts', icon: 'headphones' },
    { label: 'News', href: '/news', icon: 'news' },
    { label: 'Radio', href: '/radio', icon: 'radio' },
    { label: 'Audio', href: '/audio', icon: 'tv' }
  ];

  const aboutLinks = [
    { label: 'Discover', href: '/discover' },
    { label: 'Creators', href: '/creators' },
    { label: 'Books', href: '/books' }
  ];

  const resourceLinks = [
    { label: 'News', href: '/news' },
    { label: 'Podcasts', href: '/podcasts' },
    { label: 'Radio', href: '/radio' },
    { label: 'Audio', href: '/audio' },
    { label: 'Books', href: '/books' }
  ];

  function isActive(href: string) {
    return $page.url.pathname === href || (href !== '/' && $page.url.pathname.startsWith(href));
  }

  function handleSearchSubmit(e: Event) {
    e.preventDefault();
    if (searchQuery.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    }
  }

  function closeMenus() {
    isUserMenuOpen = false;
    isAboutOpen = false;
    isResourcesOpen = false;
  }
</script>

<svelte:window on:click={closeMenus} on:keydown={(e) => e.key === 'Escape' && ((isMobileMenuOpen = false), closeMenus())} />

<header class="site-header">
  <!-- Desktop -->
  <div class="desktop-bar">
    <div class="container header-row">
      <div class="left">
        <a href="/" class="brand" aria-label="Arabic Diraco home">
          <img src="/arabicdiraco.svg" alt="Arabic Diraco" class="brand-logo" width="114" height="20" />
        </a>
        <nav class="channel-nav" aria-label="Media channels">
          {#each channels as link}
            <a href={link.href} class="pill" class:active={isActive(link.href)} class:optional={link.href === '/audio'}>
              {#if link.icon === 'headphones'}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" /></svg>
              {:else if link.icon === 'news'}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" /><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z" /></svg>
              {:else if link.icon === 'radio'}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" /></svg>
              {:else}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="15" rx="2" /><polyline points="17 2 12 7 7 2" /></svg>
              {/if}
              <span>{link.label}</span>
            </a>
          {/each}

          <div class="menu-wrap">
            <button type="button" class="pill" aria-expanded={isAboutOpen} on:click|stopPropagation={() => (isAboutOpen = !isAboutOpen, isUserMenuOpen = false)}>
              About
              <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9" /></svg>
            </button>
            {#if isAboutOpen}
              <div class="dropdown" on:mousedown|stopPropagation>
                {#each aboutLinks as item}
                  <a href={item.href} class="dropdown-item" on:click={closeMenus}>{item.label}</a>
                {/each}
              </div>
            {/if}
          </div>

          <a href="/discover" class="pill work-link">Our Work</a>
        </nav>
      </div>

      <div class="right">
        <form class="search-pill" on:submit={handleSearchSubmit} role="search">
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
          <input type="search" placeholder="Search" bind:value={searchQuery} aria-label="Search" />
        </form>

        {#if user}
          <a href="/notifications" class="ghost-btn notice" aria-label="Notifications ({unreadCount} unread)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
            {#if unreadCount > 0}<span class="dot"></span>{/if}
          </a>
          <div class="menu-wrap">
            <button type="button" class="avatar-btn" on:click|stopPropagation={() => (isUserMenuOpen = !isUserMenuOpen, isAboutOpen = false)} aria-expanded={isUserMenuOpen} aria-label="Account menu">
              {#if user.avatarUrl}
                <img src={user.avatarUrl} alt="" />
              {:else}
                <span>{user.displayName ? user.displayName[0].toUpperCase() : 'U'}</span>
              {/if}
            </button>
            {#if isUserMenuOpen}
              <div class="dropdown dropdown-right" on:mousedown|stopPropagation>
                <div class="dropdown-head">
                  <strong>{user.displayName}</strong>
                  <span>@{user.username}</span>
                </div>
                <a href="/profile" class="dropdown-item" on:click={closeMenus}>Profile</a>
                <a href="/saved" class="dropdown-item" on:click={closeMenus}>Saved</a>
                <a href="/settings" class="dropdown-item" on:click={closeMenus}>Settings</a>
                <button type="button" class="dropdown-item" on:click={() => themeStore.toggle()}>Toggle theme</button>
                <form action="/api/auth/logout" method="POST">
                  <button type="submit" class="dropdown-item danger">Sign out</button>
                </form>
              </div>
            {/if}
          </div>
        {:else}
          <a href="/login" class="ghost-btn">Login</a>
          <a href="/register" class="submit-btn">Submit</a>
        {/if}
      </div>
    </div>
  </div>

  <!-- Mobile -->
  <div class="mobile-bar">
    <div class="mobile-top">
      <a href="/" class="brand" aria-label="Arabic Diraco home">
        <img src="/arabicdiraco.svg" alt="Arabic Diraco" class="brand-logo mobile-logo" width="126" height="22" />
      </a>
      <div class="mobile-actions">
        <div class="menu-wrap">
          <button type="button" class="resources-btn" on:click|stopPropagation={() => (isResourcesOpen = !isResourcesOpen)}>Resources</button>
          {#if isResourcesOpen}
            <div class="dropdown dropdown-right" on:mousedown|stopPropagation>
              {#each resourceLinks as item}
                <a href={item.href} class="dropdown-item" on:click={closeMenus}>{item.label}</a>
              {/each}
            </div>
          {/if}
        </div>
        {#if user}
          <a href="/profile" class="ghost-btn compact">Account</a>
        {:else}
          <a href="/login" class="ghost-btn compact">Login</a>
          <a href="/register" class="submit-btn compact">Submit</a>
        {/if}
        <button type="button" class="hamburger" aria-label="Open menu" aria-expanded={isMobileMenuOpen} on:click|stopPropagation={() => (isMobileMenuOpen = true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" /></svg>
        </button>
      </div>
    </div>

    <form class="mobile-search" on:submit={handleSearchSubmit} role="search">
      <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
      <input type="search" placeholder="Search" bind:value={searchQuery} aria-label="Search" />
    </form>
  </div>
</header>

{#if isMobileMenuOpen}
  <div class="sheet-backdrop" on:click={() => (isMobileMenuOpen = false)}></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Site menu">
    <div class="sheet-head">
      <img src="/arabicdiraco.svg" alt="Arabic Diraco" class="brand-logo mobile-logo" width="126" height="22" />
      <button type="button" class="icon-round" aria-label="Close menu" on:click={() => (isMobileMenuOpen = false)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
      </button>
    </div>
    <p class="sheet-kicker">Channels & media</p>
    {#each channels as link}
      <a href={link.href} class="sheet-link" on:click={() => (isMobileMenuOpen = false)}>{link.label}</a>
    {/each}
    <p class="sheet-kicker">Explore</p>
    {#each aboutLinks as item}
      <a href={item.href} class="sheet-link" on:click={() => (isMobileMenuOpen = false)}>{item.label}</a>
    {/each}
    {#if user}
      <a href="/settings" class="sheet-link" on:click={() => (isMobileMenuOpen = false)}>Settings</a>
    {:else}
      <a href="/login" class="sheet-link" on:click={() => (isMobileMenuOpen = false)}>Login</a>
      <a href="/register" class="sheet-link" on:click={() => (isMobileMenuOpen = false)}>Register</a>
    {/if}
  </div>
{/if}

<style>
  .site-header {
    background: #fff;
    border-bottom: 1px solid #f1f5f9;
    position: sticky;
    top: 0;
    z-index: 30;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
    width: 100%;
  }

  .header-row,
  .left,
  .right,
  .channel-nav,
  .mobile-top,
  .mobile-actions {
    display: flex;
    align-items: center;
  }

  .header-row {
    justify-content: space-between;
    gap: 0.75rem;
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .left {
    flex: 1;
    min-width: 0;
  }

  .left,
  .channel-nav {
    gap: 4px;
    min-width: 0;
  }

  .channel-nav {
    overflow: hidden;
  }

  .brand {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    margin-right: 8px;
  }

  .brand-logo {
    display: block;
    height: 20px;
    width: auto;
    max-height: 20px;
    max-width: 52px;
    object-fit: contain;
  }

  .mobile-logo {
    height: 22px;
    max-height: 22px;
    max-width: 140px;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 10px;
    font-size: 13px;
    font-weight: 600;
    color: rgba(15, 23, 32, 0.8);
    border-radius: 9999px;
    white-space: nowrap;
    background: transparent;
    border: none;
    cursor: pointer;
    font-family: inherit;
  }

  .pill svg {
    width: 14px;
    height: 14px;
    color: var(--navy);
    flex-shrink: 0;
  }

  .pill .chev {
    width: 12px;
    height: 12px;
    color: inherit;
    opacity: 0.6;
  }

  .pill:hover,
  .pill.active {
    color: var(--navy);
    background: #f1f5f9;
  }

  .pill.active {
    font-weight: 700;
  }

  .optional {
    display: none;
  }

  @media (min-width: 1100px) {
    .optional {
      display: inline-flex;
    }
  }

  .work-link {
    display: none;
  }

  @media (min-width: 1200px) {
    .work-link {
      display: inline-flex;
    }
  }

  .right {
    gap: 8px;
    flex-shrink: 0;
  }

  .search-pill,
  .mobile-search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-pill {
    display: none;
  }

  @media (min-width: 1024px) {
    .search-pill {
      display: flex;
    }
  }

  .search-pill input,
  .mobile-search input {
    height: 36px;
    width: 140px;
    padding: 0 12px 0 32px;
    border: 1px solid #e2e8f0;
    border-radius: 0;
    background: #f1f3f7;
    color: var(--ink);
    font-size: 12px;
    appearance: none;
    -webkit-appearance: none;
  }

  .search-pill input:focus,
  .mobile-search input:focus {
    outline: none;
    background: #fff;
    box-shadow: 0 0 0 2px rgba(23, 58, 99, 0.18);
  }

  .search-pill input::-webkit-search-decoration,
  .search-pill input::-webkit-search-cancel-button,
  .mobile-search input::-webkit-search-decoration,
  .mobile-search input::-webkit-search-cancel-button {
    -webkit-appearance: none;
  }

  @media (min-width: 1100px) {
    .search-pill input {
      width: 220px;
    }
  }

  .search-icon {
    position: absolute;
    left: 10px;
    width: 14px;
    height: 14px;
    color: #94a3b8;
    pointer-events: none;
  }

  .ghost-btn,
  .submit-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    padding: 0 14px;
    border-radius: 9999px;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  .ghost-btn {
    color: rgba(15, 23, 32, 0.8);
  }

  .ghost-btn:hover {
    color: var(--navy);
    background: #f1f5f9;
  }

  .submit-btn {
    background: var(--navy);
    color: #fff;
    box-shadow: 0 1px 2px rgba(15, 23, 32, 0.08);
  }

  .submit-btn:hover {
    background: var(--navy-dark);
  }

  .compact {
    height: 28px;
    padding: 0 10px;
  }

  .notice {
    position: relative;
    width: 36px;
    padding: 0;
  }

  .dot {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--danger);
  }

  .menu-wrap {
    position: relative;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 200px;
    background: #fff;
    border: 1px solid #f1f5f9;
    border-radius: 12px;
    box-shadow: 0 16px 40px rgba(15, 23, 32, 0.12);
    padding: 6px;
    z-index: 50;
  }

  .dropdown-right {
    left: auto;
    right: 0;
  }

  .dropdown-head {
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    border-bottom: 1px solid #f1f5f9;
    margin-bottom: 4px;
  }

  .dropdown-head span {
    font-size: 12px;
    color: var(--text-muted);
  }

  .dropdown-item {
    display: block;
    width: 100%;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 500;
    border-radius: 8px;
    text-align: left;
    background: none;
    border: none;
    color: var(--ink);
    font-family: inherit;
    cursor: pointer;
  }

  .dropdown-item:hover {
    background: #f1f5f9;
    color: var(--navy);
  }

  .dropdown-item.danger {
    color: var(--danger);
  }

  .avatar-btn {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    overflow: hidden;
    background: var(--navy);
    color: #fff;
    font-weight: 700;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .avatar-btn img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .desktop-bar {
    display: none;
  }

  .mobile-bar {
    display: flex;
    flex-direction: column;
    background: #fff;
  }

  @media (min-width: 768px) {
    .desktop-bar {
      display: block;
    }
    .mobile-bar {
      display: none;
    }
  }

  .mobile-top {
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid #f1f5f9;
  }

  .mobile-actions {
    gap: 4px;
  }

  .icon-round,
  .hamburger {
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    color: #475569;
    background: none;
    border: none;
    cursor: pointer;
  }

  .icon-round svg,
  .hamburger svg {
    width: 14px;
    height: 14px;
  }

  .hamburger {
    border: 1px solid #e2e8f0;
    color: var(--ink);
  }

  .resources-btn {
    font-size: 12px;
    font-weight: 600;
    color: #334155;
    background: none;
    border: none;
    padding: 4px 6px;
    cursor: pointer;
    font-family: inherit;
  }

  .mobile-search {
    margin: 8px 14px 0;
  }

  .mobile-search input {
    width: 100%;
    height: 36px;
  }

  .sheet-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 32, 0.35);
    z-index: 80;
  }

  .sheet {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(320px, 92vw);
    background: #fff;
    z-index: 90;
    padding: 20px 24px;
    overflow-y: auto;
    box-shadow: -8px 0 30px rgba(15, 23, 32, 0.12);
  }

  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }

  .sheet-kicker {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
    margin: 1.25rem 0 0.35rem;
  }

  .sheet-link {
    display: block;
    padding: 8px 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }

  .sheet-link:hover {
    color: var(--navy);
  }
</style>
