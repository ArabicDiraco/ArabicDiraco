<script lang="ts">
  import { page } from '$app/stores';
  import type { PublicNavigation, PublicNavigationLink } from '@arabicdiraco/sdk';
  import type { UserProfile } from '@arabicdiraco/sdk';
  import ProfilePicture from '$components/profile/ProfilePicture.svelte';
  import { deviceProfile } from '$lib/stores/deviceProfile';
  import SmartSearch from './SmartSearch.svelte';

  export let user: UserProfile | null = null;
  /** Without a way to log in, visitors get what they saved in this browser instead. */
  export let canLogIn = true;
  export let unreadCount: number = 0;
  export let chatUnread: number = 0;
  /** Sign-in and consent screens: narrow bar with only the lock icon. */
  export let secure = false;
  /** Links shared by every DIRACO website (admin: Menu & footer); null until the API has answered. */
  export let navigation: PublicNavigation | null = null;

  const primaryLinks: PublicNavigationLink[] = [
    { label: 'Online Banking', href: '/Banking', external: false },
    { label: 'Markets', href: '/markets', external: false },
    { label: 'HomeNet', href: '/homenet', external: false }
  ];

  $: void navigation;
  $: path = $page.url.pathname;
  $: totalUnread = unreadCount + chatUnread;

  function isActive(href: string, currentPath: string) {
    if (!href.startsWith('/')) return false;
    const a = href.toLowerCase();
    const b = currentPath.toLowerCase();
    return b === a || b.startsWith(`${a}/`);
  }
</script>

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
      </nav>

      <div class="ad-user">
        {#if !user && canLogIn}
          <!-- Phones only: sleek pill button beside the person icon (same pattern as Diraco Pay) -->
          <a href="/register?redirectTo={encodeURIComponent(path)}" class="ad-mobile-cta" data-sveltekit-reload>Join</a>
        {/if}

        {#if user || !canLogIn}
          <a href="/saved" class="saved-btn" aria-label="Saved" aria-current={isActive('/saved', path) ? 'page' : undefined}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
              <path d="m18.5 20.5-6.5-4-6.5 4V5.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2z" />
            </svg>
            <span>Saved</span>
          </a>
          <a
            href="/profile"
            class="user-btn"
            aria-label={totalUnread > 0 ? `Your profile (${totalUnread} unread)` : 'Your profile'}
            aria-current={isActive('/profile', path) ? 'page' : undefined}
          >
            {#if user}<ProfilePicture photo={user.avatarUrl} />{:else}<ProfilePicture picture={$deviceProfile.picture} />{/if}
            {#if totalUnread > 0}<span class="dot"></span>{/if}
          </a>
        {:else}
          <a href="/login?redirectTo={encodeURIComponent(path)}" class="user-btn" data-sveltekit-reload aria-label="Log in"><ProfilePicture /></a>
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
    background: #ffffff;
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

  .ad-nav-link:hover {
    background: var(--ad-fill);
  }

  .ad-nav-link.active {
    background: var(--ad-ink);
    color: #ffffff;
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

  /* Room for a thumb, without a bigger picture. */
  .user-btn::after {
    content: '';
    position: absolute;
    inset: -0.375rem;
  }

  .user-btn:hover {
    opacity: 0.85;
  }

  .user-btn[aria-current='page'] {
    box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px var(--ad-ink);
  }

  .user-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 4px rgba(18, 20, 23, 0.12);
  }

  .saved-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    height: 2rem;
    padding: 0 0.875rem 0 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  .saved-btn:hover {
    background: var(--ad-fill-hover);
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

  /* The smallest phones, and tablets where the search field stands in the same line: the bookmark says enough. */
  @media (max-width: 350px), (min-width: 861px) and (max-width: 960px) {
    .saved-btn {
      padding: 0 0.5rem;
    }

    .saved-btn span {
      display: none;
    }
  }
</style>
