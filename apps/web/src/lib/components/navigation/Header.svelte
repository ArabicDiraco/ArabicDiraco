<script lang="ts">
  import { page } from '$app/stores';
  import { themeStore } from '$lib/stores/theme';
  import type { PublicNavigation, PublicNavigationLink } from '@arabicdiraco/sdk';
  import type { UserProfile } from '@arabicdiraco/sdk';
  import SmartSearch from './SmartSearch.svelte';

  export let user: UserProfile | null = null;
  export let unreadCount: number = 0;
  export let chatUnread: number = 0;
  /** Sign-in and consent screens: narrow bar with only the lock icon. */
  export let secure = false;
  /** Links shared by every DIRACO website (admin: Menu & footer); null until the API has answered. */
  export let navigation: PublicNavigation | null = null;

  let isUserMenuOpen = false;
  let isMoreOpen = false;
  const userMenuId = 'user-menu';
  const moreMenuId = 'more-menu';

  const primaryLinks: PublicNavigationLink[] = [
    { label: 'News', href: '/news', external: false },
    { label: 'Markets', href: '/markets', external: false },
    { label: 'Invest', href: '/invest', external: false }
  ];

  // Corporate and additional links shown in the More dropdown (populated from CMS navigation when loaded).
  const defaultLinks: PublicNavigationLink[] = [
    { label: 'About', href: '/about', external: false },
    { label: 'Our Investments', href: '/investments', external: false },
    { label: 'Our Group', href: '/group', external: false },
    { label: 'Corporate Strategy', href: '/strategy', external: false },
    { label: 'News', href: '/news', external: false },
    { label: 'Markets', href: '/markets', external: false },
    { label: 'Meetings', href: '/meetings', external: false },
    { label: 'Contact', href: '/contact', external: false }
  ];

  $: path = $page.url.pathname;
  // Close dropdowns after any navigation.
  $: if ($page.url) {
    isUserMenuOpen = false;
    isMoreOpen = false;
  }

  $: primaryHrefs = new Set(primaryLinks.map((l) => l.href));
  $: allLinks = navigation?.header?.length ? navigation.header : defaultLinks;
  $: moreLinks = allLinks.filter((l) => !primaryHrefs.has(l.href));
  $: moreActive = moreLinks.some((l) => isActive(l.href, path));
  $: totalUnread = unreadCount + chatUnread;

  function isActive(href: string, currentPath: string) {
    if (!href.startsWith('/')) return false;
    return currentPath === href || currentPath.startsWith(`${href}/`);
  }

  function closeMenus() {
    isUserMenuOpen = false;
    isMoreOpen = false;
  }

  function toggleMore() {
    isMoreOpen = !isMoreOpen;
    if (isMoreOpen) isUserMenuOpen = false;
  }

  function toggleUserMenu() {
    isUserMenuOpen = !isUserMenuOpen;
    if (isUserMenuOpen) isMoreOpen = false;
  }
</script>

<svelte:window on:click={closeMenus} on:keydown={(e) => e.key === 'Escape' && closeMenus()} />

<header class="ad-topbar" class:is-secure={secure}>
  <div class="ad-topbar-inner">
    <a href="/" class="ad-brand" aria-label="Arabic Diraco home">
      <img src="/brand/arabic-diraco-logo.svg" alt="Arabic Diraco" width="1218" height="320" />
    </a>

    {#if secure}
      <span class="ad-lock" role="img" aria-label="Secure connection">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zm-7-2a2 2 0 1 1 4 0v2h-4V7zm3 9.73V18h-2v-1.27a2 2 0 1 1 2 0z" />
        </svg>
      </span>
    {:else}
      <div class="ad-search"><SmartSearch /></div>

      <nav class="ad-nav" aria-label="Main menu">
        {#each primaryLinks as link}
          {@const active = isActive(link.href, path)}
          <a
            href={link.href}
            class="ad-nav-link"
            class:active
            aria-current={active ? 'page' : undefined}>{link.label}</a>
        {/each}

        {#if moreLinks.length > 0}
          <div class="menu-wrap">
            <button
              type="button"
              class="ad-nav-link ad-more-btn"
              class:active={moreActive}
              class:open={isMoreOpen}
              on:click|stopPropagation={toggleMore}
              aria-expanded={isMoreOpen}
              aria-haspopup="menu"
              aria-controls={moreMenuId}
            >
              <span>More</span>
              <svg class="ad-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>

            {#if isMoreOpen}
              <div class="dropdown" id={moreMenuId} role="menu" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
                {#each moreLinks as link}
                  {@const active = isActive(link.href, path)}
                  <a
                    href={link.href}
                    class="dropdown-item"
                    class:current={active}
                    role="menuitem"
                    target={link.external ? '_blank' : undefined}
                    rel={link.external ? 'noopener noreferrer' : undefined}
                    on:click={closeMenus}>{link.label}</a>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </nav>

      <div class="ad-user">
        {#if !user}
          <!-- Phones only: sleek pill button beside the person icon (same pattern as Diraco Pay) -->
          <a href="/register?redirectTo={encodeURIComponent(path)}" class="ad-mobile-cta" data-sveltekit-reload>Join</a>
        {/if}

        {#if user}
          <button
            type="button"
            class="user-btn"
            class:active={isUserMenuOpen}
            on:click|stopPropagation={toggleUserMenu}
            aria-expanded={isUserMenuOpen}
            aria-haspopup="menu"
            aria-controls={userMenuId}
            aria-label={totalUnread > 0 ? `Account menu (${totalUnread} unread)` : 'Account menu'}
          >
            <img src={user.avatarUrl || '/icons/user.png'} alt="" width="32" height="32" />
            {#if totalUnread > 0}<span class="dot"></span>{/if}
          </button>

          {#if isUserMenuOpen}
            <div class="dropdown" id={userMenuId} role="menu" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
              <div class="dropdown-head">
                <strong>{user.displayName}</strong>
                <span>@{user.username}</span>
              </div>
              <a href="/messages" class="dropdown-item" class:current={isActive('/messages', path)} role="menuitem" on:click={closeMenus}>
                Messages{#if chatUnread > 0} ({chatUnread}){/if}
              </a>
              <a href="/workspace" class="dropdown-item" class:current={isActive('/workspace', path)} role="menuitem" on:click={closeMenus}>Workspace</a>
              <a href="/notifications" class="dropdown-item" class:current={isActive('/notifications', path)} role="menuitem" on:click={closeMenus}>
                Notifications{#if unreadCount > 0} ({unreadCount}){/if}
              </a>
              <a href="/profile" class="dropdown-item" class:current={isActive('/profile', path)} role="menuitem" on:click={closeMenus}>Profile</a>
              <a href="/saved" class="dropdown-item" class:current={isActive('/saved', path)} role="menuitem" on:click={closeMenus}>Saved</a>
              <a href="/settings" class="dropdown-item" class:current={isActive('/settings', path)} role="menuitem" on:click={closeMenus}>Settings</a>
              <button type="button" class="dropdown-item" role="menuitem" on:click={() => themeStore.toggle()}>Toggle theme</button>
              <form action="/api/auth/logout" method="POST">
                <button type="submit" class="dropdown-item danger" role="menuitem">Sign out</button>
              </form>
            </div>
          {/if}
        {:else}
          <a href="/login?redirectTo={encodeURIComponent(path)}" class="user-btn" data-sveltekit-reload aria-label="Log in">
            <img src="/icons/user.png" alt="" width="32" height="32" />
          </a>
        {/if}
      </div>
    {/if}
  </div>
</header>

<style>
  .ad-topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    background: rgba(255, 255, 255, 0.96);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--ad-line);
  }

  .ad-topbar-inner {
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 var(--gutter);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 64px;
  }

  .is-secure .ad-topbar-inner {
    max-width: 40rem;
    justify-content: space-between;
    padding-top: 0.75rem;
    padding-bottom: 0.75rem;
  }

  .ad-brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
    text-decoration: none;
  }

  .ad-brand img {
    height: 38px;
    width: auto;
    display: block;
  }

  .ad-lock {
    color: var(--ad-ink);
    display: inline-flex;
    align-items: center;
  }

  .ad-search {
    position: relative;
    flex: 1 1 16rem;
    max-width: 28rem;
    margin-inline: auto 0.5rem;
    display: flex;
    align-items: center;
  }

  .ad-nav {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .ad-nav-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.375rem 0.875rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.4;
    color: var(--ad-ink);
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }

  .ad-nav-link:hover,
  .ad-more-btn.open:not(.active) {
    background: var(--ad-fill);
  }

  .ad-nav-link.active {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .ad-chevron {
    transition: transform 0.15s ease;
  }

  .ad-more-btn.open .ad-chevron {
    transform: rotate(180deg);
  }

  .menu-wrap {
    position: relative;
  }

  .ad-user {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.625rem;
  }

  .ad-mobile-cta {
    display: none;
    align-items: center;
    height: 2rem;
    padding: 0 0.875rem;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  .ad-mobile-cta:hover {
    background: #2a2e35;
  }

  /* Same height as the menu pills, so the icon sits on their line */
  .user-btn {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }

  .user-btn img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    transition: opacity 0.15s ease;
  }

  .user-btn:hover img,
  .user-btn.active img {
    opacity: 0.85;
  }

  .user-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.12);
  }

  .dot {
    position: absolute;
    top: 0;
    right: 0;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--ad-error);
    border: 1.5px solid #ffffff;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 40;
    min-width: 13rem;
    padding: 0.375rem 0;
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
  }

  .dropdown-head {
    display: flex;
    flex-direction: column;
    padding: 0.5rem 1rem 0.625rem;
    margin-bottom: 0.25rem;
    border-bottom: 1px solid var(--ad-line);
    font-size: 0.875rem;
  }

  .dropdown-head strong {
    color: var(--ad-ink);
  }

  .dropdown-head span {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .dropdown-item {
    display: block;
    width: 100%;
    padding: 0.5rem 1rem;
    border: 0;
    background: none;
    font: inherit;
    font-size: 0.875rem;
    text-align: left;
    color: var(--ad-text);
    text-decoration: none;
    cursor: pointer;
  }

  .dropdown-item.danger {
    color: var(--ad-error);
  }

  .dropdown-item:hover,
  .dropdown-item.current {
    background: var(--ad-band);
  }

  @media (max-width: 860px) {
    .ad-topbar:not(.is-secure) .ad-topbar-inner {
      flex-wrap: wrap;
      row-gap: 0.625rem;
      padding-block: 0.75rem;
    }

    /* Search gets its own full-width row under the logo and menu */
    .ad-search {
      order: 3;
      flex-basis: 100%;
      max-width: none;
      margin: 0;
    }
  }

  @media (max-width: 640px) {
    .ad-topbar:not(.is-secure) .ad-topbar-inner {
      position: relative;
      flex-direction: column;
      align-items: stretch;
      flex-wrap: nowrap;
      gap: 0.5rem;
    }

    .ad-brand {
      align-self: flex-start;
    }

    /* Person icon stays in the top-right corner, centred on the logo (38px high) */
    .ad-user {
      position: absolute;
      top: calc(0.75rem + 3px);
      right: var(--gutter);
    }

    /* Phones: hide desktop pill menu (bottom MobileNav + search cover navigation) */
    .ad-nav {
      display: none;
    }

    .ad-mobile-cta {
      display: inline-flex;
    }
  }
</style>
