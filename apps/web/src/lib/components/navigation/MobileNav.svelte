<script lang="ts">
  import { page } from '$app/stores';
  import { playerStore } from '$lib/stores/player';

  export let user: any = null;
  export let canLogIn = true;

  $: items = [
    { label: 'Home', href: '/', icon: 'home' },
    { label: 'News', href: '/news', icon: 'news' },
    { label: 'Radio', href: '/radio', icon: 'radio' },
    { label: 'Podcasts', href: '/podcasts', icon: 'podcast' },
    user ? { label: 'Account', href: '/profile', icon: 'person' } : canLogIn ? { label: 'Log in', href: '/login', icon: 'person' } : { label: 'Saved', href: '/saved', icon: 'saved' }
  ];

  function isActive(href: string) {
    const path = $page.url.pathname;
    if (href === '/') return path === '/';
    return path === href || path.startsWith(`${href}/`);
  }
</script>

<nav class="mini-dock" class:raised={!!$playerStore.currentTrack} aria-label="Mini navigation">
  <div class="mini-dock-inner">
    {#each items as item}
      <a
        href={item.href}
        class="dock-item"
        class:active={isActive(item.href)}
        aria-current={isActive(item.href) ? 'page' : undefined}
      >
        <span class="icon" aria-hidden="true">
          {#if item.icon === 'home'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
          {:else if item.icon === 'news'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
              <path d="M18 14h-8M15 18h-5M10 6h8v4h-8z" />
            </svg>
          {:else if item.icon === 'radio'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19" />
              <circle cx="12" cy="12" r="2" />
            </svg>
          {:else if item.icon === 'podcast'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8" />
            </svg>
          {:else if item.icon === 'saved'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          {:else}
            <img class="person" src="/icons/user.svg" alt="" width="20" height="20" />
          {/if}
        </span>
        <span class="label">{item.label}</span>
      </a>
    {/each}
  </div>
</nav>

<style>
  /* Sticky, not fixed: it floats at the bottom of the screen while you scroll,
     and once the footer comes into view it settles into its own spot at the
     bottom of the footer instead of covering the footer links. */
  .mini-dock {
    position: sticky;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    z-index: 96;
    display: flex;
    justify-content: center;
    width: 100%;
    margin: 0.25rem 0 calc(16px + env(safe-area-inset-bottom, 0px));
    pointer-events: none;
  }

  .mini-dock.raised {
    bottom: calc(var(--player-height) + 12px + env(safe-area-inset-bottom, 0px));
  }

  /* Glass: the page shows through, blurred and a little more colourful, with a light edge on top. */
  .mini-dock-inner {
    pointer-events: auto;
    display: flex;
    align-items: stretch;
    gap: 2px;
    padding: 4px;
    background: linear-gradient(rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.52));
    border-radius: 999px;
    box-shadow:
      inset 0 0 0 1px rgba(255, 255, 255, 0.55),
      inset 0 1px 1px rgba(255, 255, 255, 0.95),
      0 0 0 0.5px rgba(16, 18, 24, 0.1),
      0 10px 32px rgba(16, 18, 24, 0.16);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
  }

  :global(html.dark) .mini-dock-inner {
    background: linear-gradient(rgba(44, 46, 52, 0.72), rgba(28, 30, 34, 0.6));
    box-shadow:
      inset 0 0 0 1px rgba(255, 255, 255, 0.08),
      inset 0 1px 1px rgba(255, 255, 255, 0.2),
      0 10px 32px rgba(0, 0, 0, 0.4);
  }

  .dock-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 66px;
    min-height: 50px;
    padding: 6px 8px;
    border-radius: 999px;
    color: #43474f;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 0.2s, transform 0.2s;
  }

  .dock-item:hover {
    color: var(--ad-ink);
  }

  .dock-item:active {
    transform: scale(0.94);
  }

  .dock-item.active {
    background: rgba(18, 20, 23, 0.09);
    color: var(--ad-ink);
    font-weight: 700;
  }

  .dock-item:focus-visible {
    outline: 2px solid var(--ad-ink);
    outline-offset: -2px;
  }

  :global(html.dark) .dock-item {
    color: #d3d6db;
  }

  :global(html.dark) .dock-item:hover,
  :global(html.dark) .dock-item.active {
    color: #ffffff;
  }

  :global(html.dark) .dock-item.active {
    background: rgba(255, 255, 255, 0.14);
  }

  @media (prefers-reduced-transparency: reduce) {
    .mini-dock-inner {
      background: #ffffff;
    }

    :global(html.dark) .mini-dock-inner {
      background: #1c1e22;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dock-item {
      transition: none;
    }
  }

  .icon svg {
    display: block;
    width: 20px;
    height: 20px;
    stroke-width: 1.9;
  }

  /* the account picture */
  .icon img.person {
    width: 20px;
    height: 20px;
    margin: -2px 0;
    border-radius: 50%;
  }

  /* small phones: five items must fit without touching the screen edges */
  @media (max-width: 380px) {
    .dock-item {
      min-width: 58px;
      padding-inline: 4px;
    }
  }

  @media (min-width: 768px) {
    .mini-dock {
      bottom: 24px;
      margin-bottom: 24px;
    }

    .mini-dock.raised {
      bottom: calc(var(--player-height) + 16px);
    }

    .dock-item {
      min-width: 80px;
      font-size: 11px;
    }

    .icon svg {
      width: 20px;
      height: 20px;
    }

    .icon img.person {
      width: 24px;
      height: 24px;
    }
  }
</style>
