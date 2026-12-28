<script lang="ts">
  import { page } from '$app/stores';
  import SmartSearch from './SmartSearch.svelte';

  /** Signed in at auth.diraco.com, or null. */
  export let user: { displayName: string; email: string; avatarUrl: string | null } | null = null;
  /** Account page on auth.diraco.com, where the payer changes profile and password. */
  export let accountUrl: string | null = null;

  const links = [
    { href: '/personal', label: 'Personal' },
    { href: '/business', label: 'Business' },
    { href: '/authentic', label: 'Authentic' }
  ];

  /**
   * The person icon (as on the main site). Signed out it signs in at auth.diraco.com and comes
   * back to the same page; signed in it opens the account menu.
   */
  let menuOpen = false;
  const menuId = 'user-menu';

  $: path = $page.url.pathname;
  // close the menu after any navigation
  $: if ($page.url) menuOpen = false;

  function onWindowClick() {
    menuOpen = false;
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === 'Escape') menuOpen = false;
  }
  const isActive = (href: string, path: string) => path === href || path.startsWith(`${href}/`);
</script>

<svelte:window on:click={onWindowClick} on:keydown={onWindowKey} />

<header class="topbar">
  <div class="container topbar-inner">
    <a href="/" class="brand" aria-label="Diraco Pay home">
      <img src="/brand/arabic-diraco-logo.svg" alt="Arabic Diraco" width="1218" height="320" />
    </a>
    <div class="search"><SmartSearch /></div>
    <nav class="nav" aria-label="Main menu">
      {#each links as item}
        {@const active = isActive(item.href, path)}
        <a href={item.href} class="nav-link" class:active aria-current={active ? 'page' : undefined}>{item.label}</a>
      {/each}
    </nav>
    <div class="user">
      <!-- phones only: install Diraco Pay on the home screen -->
      <a href="/app" class="get-app">Get the App</a>
      {#if user}
        <button type="button" class="user-btn" class:active={menuOpen} on:click|stopPropagation={() => (menuOpen = !menuOpen)} aria-expanded={menuOpen} aria-haspopup="menu" aria-controls={menuId} aria-label="Account menu">
          <img src={user.avatarUrl || '/icons/user.png'} alt="" width="32" height="32" />
        </button>
        {#if menuOpen}
          <div class="dropdown" id={menuId} role="menu" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
            <div class="dropdown-head">
              <strong>{user.displayName}</strong>
              <span>{user.email}</span>
              {#if $page.data.membership}<span class="acct">{$page.data.membership.type === 'business' ? $page.data.membership.displayName : 'Personal account'} · <span class="ref">{$page.data.membership.reference}</span></span>{/if}
            </div>
            <a href="/dashboard" class="dropdown-item" role="menuitem">Dashboard</a>
            <a href="/payments" class="dropdown-item" role="menuitem">My payments</a>
            <a href="/help" class="dropdown-item" role="menuitem" class:current={isActive('/help', path)}>Help</a>
            {#if accountUrl}<a href={accountUrl} class="dropdown-item" role="menuitem">Account settings</a>{/if}
            <form action="/auth/logout" method="POST">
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
  </div>
</header>

<style>
  /* The height of this bar, for what stays in sight right under it (dashboard/card/design). */
  :global(:root) {
    --topbar: 65px;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    background: #ffffff;
    border-bottom: 1px solid var(--ad-line);
  }

  .topbar-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-height: 64px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    text-decoration: none;
  }

  .brand img {
    height: 38px;
    width: auto;
  }

  .search {
    position: relative;
    flex: 1 1 18rem;
    max-width: 30rem;
    margin-inline: auto 0.5rem;
    display: flex;
    align-items: center;
  }

  .nav {
    display: flex;
    gap: 0.375rem;
  }

  .nav-link {
    padding: 0.375rem 0.875rem;
    border-radius: 999px;
    font-family: var(--ad-heading-font);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-ink);
    text-decoration: none;
  }

  .nav-link:hover {
    background: var(--ad-fill);
  }

  .nav-link.active {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .user {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.625rem;
  }

  .get-app {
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

  .get-app:hover {
    background: #2a2e35;
  }

  /* same height as the menu pills, so the icon sits on their line */
  .user-btn {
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
    outline: 2px solid var(--ad-ink);
    outline-offset: 2px;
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

  .dropdown-head .ref {
    white-space: nowrap;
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
    background: var(--ad-fill);
  }

  @media (max-width: 860px) {
    :global(:root) {
      --topbar: 117px;
    }

    .topbar-inner {
      flex-wrap: wrap;
      row-gap: 0.625rem;
      padding-block: 0.75rem;
    }

    /* Search gets its own full-width row under the logo and menu */
    .search {
      order: 3;
      flex-basis: 100%;
      max-width: none;
      margin: 0;
    }
  }

  @media (max-width: 640px) {
    :global(:root) {
      --topbar: 115px;
    }

    .topbar-inner {
      position: relative;
      flex-direction: column;
      align-items: stretch;
      flex-wrap: nowrap;
      gap: 0.5rem;
    }

    .brand {
      align-self: flex-start;
    }

    /* person icon stays in the top-right corner, beside the logo */
    /* centred on the logo (38px high) in the first row */
    .user {
      position: absolute;
      top: calc(0.75rem + 3px);
      right: var(--gutter);
    }

    /* phones: no Personal / Business in the bar; the bar keeps Get the App and the person icon */
    .nav {
      display: none;
    }

    .get-app {
      display: inline-flex;
    }
  }

  /* The smallest phones: the button stays clear of the logo. */
  @media (max-width: 350px) {
    .get-app {
      padding: 0 0.625rem;
      font-size: 0.75rem;
    }
  }
</style>
