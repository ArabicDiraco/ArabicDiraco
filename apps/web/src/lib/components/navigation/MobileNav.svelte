<script lang="ts">
  import { page } from '$app/stores';
  import { playerStore } from '$lib/stores/player';

  export let user: any = null;

  $: items = [
    { label: 'Home', href: '/', icon: 'home' },
    { label: 'Explore', href: '/discover', icon: 'explore' },
    { label: 'Collections', href: '/saved', icon: 'folder' },
    { label: user ? 'Settings' : 'Login', href: user ? '/settings' : '/login', icon: 'settings' }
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
          {:else if item.icon === 'explore'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
          {:else if item.icon === 'folder'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 14l1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          {/if}
        </span>
        <span class="label">{item.label}</span>
      </a>
    {/each}
  </div>
</nav>

<style>
  .mini-dock {
    position: fixed;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    z-index: 96;
    pointer-events: none;
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }

  .mini-dock.raised {
    bottom: calc(var(--player-height) + 12px);
  }

  .mini-dock-inner {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 1.25rem;
    padding: 8px 22px;
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--ad-line);
    border-radius: 9999px;
    box-shadow: 0 8px 30px rgba(14, 42, 63, 0.14);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }

  :global(html.dark) .mini-dock-inner {
    background: rgba(16, 38, 61, 0.94);
    border-color: var(--line);
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
  }

  .dock-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 44px;
    color: #8a96a3;
    font-size: 10px;
    font-weight: 600;
  }

  .dock-item:hover {
    color: var(--ad-palm);
  }

  .dock-item.active {
    color: var(--ad-navy);
    font-weight: 700;
    transform: scale(1.05);
  }

  :global(html.dark) .dock-item:hover {
    color: #c5d0db;
  }

  :global(html.dark) .dock-item.active {
    color: #f4f7fa;
  }

  .icon svg {
    width: 16px;
    height: 16px;
    stroke-width: 2;
  }

  .dock-item.active .icon svg {
    stroke-width: 2.5;
  }

  @media (min-width: 768px) {
    .mini-dock {
      bottom: 24px;
    }

    .mini-dock.raised {
      bottom: calc(var(--player-height) + 16px);
    }

    .mini-dock-inner {
      gap: 1.75rem;
      padding: 10px 28px;
    }

    .dock-item {
      font-size: 11px;
    }

    .icon svg {
      width: 20px;
      height: 20px;
    }
  }
</style>
