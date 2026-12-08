<script lang="ts">
  import { page } from '$app/stores';
  import { themeStore } from '$lib/stores/theme';
  import type { UserProfile } from '@w1/sdk';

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
    <div class="container">
      <div class="nav-card">
        <div class="card-top">
          <a href="/" class="brand" aria-label="W1 home">
            <img src="/w1.svg" alt="W1" class="brand-logo" width="96" height="36" />
          </a>

          <form class="search-pill" on:submit={handleSearchSubmit} role="search">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input type="search" placeholder="What are you looking for?" bind:value={searchQuery} aria-label="Search" />
          </form>

          <div class="right">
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

        <nav class="channel-nav" aria-label="Main menu">
          {#each channels as link}
            <a href={link.href} class="nav-link" class:active={isActive(link.href)}>{link.label}</a>
          {/each}

          <div class="menu-wrap">
            <button type="button" class="nav-link" aria-expanded={isAboutOpen} on:click|stopPropagation={() => (isAboutOpen = !isAboutOpen, isUserMenuOpen = false)}>
              About
              <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9" /></svg>
            </button>
            {#if isAboutOpen}
              <div class="dropdown" on:mousedown|stopPropagation>
                {#each aboutLinks as item}
                  <a href={item.href} class="dropdown-item" on:click={closeMenus}>{item.label}</a>
                {/each}
              </div>
            {/if}
          </div>

          <a href="/discover" class="nav-link" class:active={isActive('/discover')}>Our Work</a>
        </nav>
      </div>
    </div>
  </div>

  <!-- Mobile -->
  <div class="mobile-bar">
    <div class="mobile-top">
      <a href="/" class="brand" aria-label="W1 home">
        <img src="/w1.svg" alt="W1" class="brand-logo mobile-logo" width="56" height="22" />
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
      <img src="/w1.svg" alt="W1" class="brand-logo mobile-logo" width="56" height="22" />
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
  /* Coloured band with a white rounded card sitting on it */
  .site-header {
    --nav-band: var(--navy);
    background: var(--nav-band);
    position: sticky;
    top: 0;
    z-index: 30;
    width: 100%;
  }

  .nav-card {
    background: #fff;
    border-radius: 18px 18px 0 0;
    margin-top: 14px;
    padding: 18px 28px 0;
    box-shadow: 0 -2px 18px rgba(0, 0, 0, 0.12);
  }

  .card-top,
  .right,
  .channel-nav,
  .mobile-top,
  .mobile-actions {
    display: flex;
    align-items: center;
  }

  .card-top {
    gap: 28px;
  }

  .brand {
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }

  .brand-logo {
    display: block;
    height: 36px;
    width: auto;
    max-width: 120px;
    object-fit: contain;
  }

  .mobile-logo {
    height: 22px;
    max-height: 22px;
    max-width: 56px;
  }

  /* Menu row under the logo */
  .channel-nav {
    gap: 30px;
    margin-top: 14px;
    flex-wrap: wrap;
  }

  .nav-link {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 12px 0 14px;
    font-size: 15px;
    font-weight: 500;
    color: #333c44;
    white-space: nowrap;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
  }

  .nav-link .chev {
    width: 13px;
    height: 13px;
    color: var(--nav-band);
  }

  .nav-link::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 3px;
    border-radius: 3px 3px 0 0;
    background: var(--nav-band);
    transform: scaleX(0);
    transition: transform 0.15s ease;
  }

  .nav-link:hover,
  .nav-link.active {
    color: var(--ink);
  }

  .nav-link:hover::after,
  .nav-link.active::after {
    transform: scaleX(1);
  }

  .nav-link.active {
    font-weight: 700;
  }

  .right {
    gap: 8px;
    flex-shrink: 0;
    margin-left: auto;
  }

  .search-pill,
  .mobile-search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-pill {
    flex: 1;
    max-width: 460px;
  }

  .search-pill input,
  .mobile-search input {
    height: 42px;
    width: 100%;
    padding: 0 14px 0 38px;
    border: none;
    border-radius: 8px;
    background: #f1f3f7;
    color: var(--ink);
    font-size: 14px;
    appearance: none;
    -webkit-appearance: none;
  }

  .search-pill input:focus,
  .mobile-search input:focus {
    outline: none;
    background: #fff;
    box-shadow: 0 0 0 2px rgba(23, 58, 99, 0.25);
  }

  .search-pill input::-webkit-search-decoration,
  .search-pill input::-webkit-search-cancel-button,
  .mobile-search input::-webkit-search-decoration,
  .mobile-search input::-webkit-search-cancel-button {
    -webkit-appearance: none;
  }

  .search-icon {
    position: absolute;
    left: 13px;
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
    margin-top: 10px;
    border-radius: 14px 14px 0 0;
    padding-bottom: 10px;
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
