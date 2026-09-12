<script lang="ts">
  import { page } from '$app/stores';
  import { themeStore } from '$lib/stores/theme';
  import type { UserProfile } from '@w1/sdk';

  export let user: UserProfile | null = null;
  export let unreadCount: number = 0;

  let isSearchOpen = false;
  let isUserMenuOpen = false;
  let searchQuery = '';

  const navLinks = [
    { label: 'Home', href: '/' },
    { label: 'News', href: '/news' },
    { label: 'Podcasts', href: '/podcasts' },
    { label: 'Audio', href: '/audio' },
    { label: 'Radio', href: '/radio' },
    { label: 'Books', href: '/books' },
    { label: 'Discover', href: '/discover' },
    { label: 'Search', href: '/search' }
  ];

  function handleSearchSubmit(e: Event) {
    e.preventDefault();
    if (searchQuery.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    }
  }
</script>

<header class="header">
  <div class="header-inner container">
    <!-- Brand Logo -->
    <a href="/" class="brand" aria-label="W1.com Home">
      <svg class="brand-logo" viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <rect width="100" height="100" rx="20" fill="currentColor"/>
        <path d="M22 32L34 68L46 36L58 68L70 32" stroke="var(--bg-primary)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="78" cy="64" r="5" fill="#3B82F6"/>
      </svg>
      <span class="brand-name">W1</span>
    </a>

    <!-- Desktop Nav -->
    <nav class="desktop-nav" aria-label="Main Navigation">
      {#each navLinks as link}
        <a
          href={link.href}
          class="nav-link"
          class:active={$page.url.pathname === link.href || (link.href !== '/' && $page.url.pathname.startsWith(link.href))}
          aria-current={$page.url.pathname === link.href ? 'page' : undefined}
        >
          {link.label}
        </a>
      {/each}
    </nav>

    <!-- Header Actions -->
    <div class="header-actions">
      <!-- Search Trigger -->
      <form class="search-form" on:submit={handleSearchSubmit}>
        <input
          type="search"
          placeholder="Search news, podcasts, audio..."
          bind:value={searchQuery}
          class="search-input"
          aria-label="Search content"
        />
      </form>

      <!-- Theme Toggle -->
      <button
        type="button"
        class="icon-btn theme-btn"
        on:click={() => themeStore.toggle()}
        aria-label="Toggle theme"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      </button>

      {#if user}
        <!-- Notifications Bell -->
        <a href="/notifications" class="icon-btn" aria-label="Notifications ({unreadCount} unread)">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          {#if unreadCount > 0}
            <span class="notification-dot" aria-hidden="true"></span>
          {/if}
        </a>

        <!-- User Menu Trigger -->
        <div class="user-menu-wrapper">
          <button
            type="button"
            class="user-avatar-btn"
            on:click={() => (isUserMenuOpen = !isUserMenuOpen)}
            aria-expanded={isUserMenuOpen}
            aria-label="User account menu"
          >
            {#if user.avatarUrl}
              <img src={user.avatarUrl} alt={user.displayName} class="user-avatar-img" />
            {:else}
              <div class="user-avatar-fallback">{user.displayName ? user.displayName[0].toUpperCase() : 'U'}</div>
            {/if}
          </button>

          {#if isUserMenuOpen}
            <div class="dropdown-menu" role="menu">
              <div class="dropdown-header">
                <div class="user-name">{user.displayName}</div>
                <div class="user-email">@{user.username}</div>
              </div>
              <div class="dropdown-divider"></div>
              <a href="/profile" class="dropdown-item" role="menuitem" on:click={() => (isUserMenuOpen = false)}>Profile</a>
              <a href="/saved" class="dropdown-item" role="menuitem" on:click={() => (isUserMenuOpen = false)}>Saved Content</a>
              <a href="/playlists" class="dropdown-item" role="menuitem" on:click={() => (isUserMenuOpen = false)}>Playlists</a>
              <a href="/settings" class="dropdown-item" role="menuitem" on:click={() => (isUserMenuOpen = false)}>Settings</a>
              <div class="dropdown-divider"></div>
              <form action="/api/auth/logout" method="POST">
                <button type="submit" class="dropdown-item dropdown-logout" role="menuitem">Sign Out</button>
              </form>
            </div>
          {/if}
        </div>
      {:else}
        <!-- Unauthenticated -->
        <a href="/login" class="auth-btn">Sign In</a>
      {/if}
    </div>
  </div>
</header>

<style>
  .header {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: var(--header-height);
    background: var(--bg-primary);
    border-bottom: 1px solid var(--border-color);
    z-index: 100;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }

  .header-inner {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.5rem;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--text-primary);
    font-weight: 800;
    font-size: 1.35rem;
    letter-spacing: -0.03em;
  }

  .brand-logo {
    width: 32px;
    height: 32px;
    color: var(--text-primary);
  }

  .desktop-nav {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  @media (max-width: 900px) {
    .desktop-nav {
      display: none;
    }
  }

  .nav-link {
    padding: 0.5rem 0.75rem;
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--text-secondary);
    border-radius: var(--radius-md);
    transition: all 0.15s ease;
  }

  .nav-link:hover {
    color: var(--text-primary);
    background: var(--bg-secondary);
  }

  .nav-link.active {
    color: var(--accent);
    font-weight: 600;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .search-form {
    display: none;
  }

  @media (min-width: 1024px) {
    .search-form {
      display: block;
    }
  }

  .search-input {
    width: 220px;
    padding: 0.45rem 0.85rem;
    font-size: 0.875rem;
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-full);
    color: var(--text-primary);
    transition: all 0.15s ease;
  }

  .search-input:focus {
    width: 280px;
    outline: none;
    border-color: var(--border-focus);
    background: var(--bg-primary);
  }

  .icon-btn {
    position: relative;
    width: 38px;
    height: 38px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-full);
    color: var(--text-secondary);
    background: var(--bg-secondary);
    transition: all 0.15s ease;
  }

  .icon-btn:hover {
    color: var(--text-primary);
    background: var(--bg-tertiary);
  }

  .notification-dot {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
  }

  .auth-btn {
    padding: 0.45rem 1.15rem;
    font-size: 0.875rem;
    font-weight: 600;
    border-radius: var(--radius-full);
    background: var(--text-primary);
    color: var(--bg-primary);
    transition: opacity 0.15s ease;
  }

  .auth-btn:hover {
    opacity: 0.9;
  }

  .user-menu-wrapper {
    position: relative;
  }

  .user-avatar-btn {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
    color: #FFFFFF;
    font-weight: 700;
    font-size: 0.9rem;
  }

  .user-avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .dropdown-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    width: 220px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
    padding: 0.5rem;
    z-index: 200;
  }

  .dropdown-header {
    padding: 0.5rem 0.75rem;
  }

  .user-name {
    font-weight: 600;
    font-size: 0.875rem;
    color: var(--text-primary);
  }

  .user-email {
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .dropdown-divider {
    height: 1px;
    background: var(--border-subtle);
    margin: 0.35rem 0;
  }

  .dropdown-item {
    display: block;
    width: 100%;
    padding: 0.5rem 0.75rem;
    font-size: 0.875rem;
    color: var(--text-secondary);
    border-radius: var(--radius-md);
    text-align: left;
    transition: all 0.15s ease;
  }

  .dropdown-item:hover {
    color: var(--text-primary);
    background: var(--bg-secondary);
  }

  .dropdown-logout {
    color: var(--danger);
  }

  .dropdown-logout:hover {
    background: var(--danger-subtle);
    color: var(--danger);
  }
</style>
