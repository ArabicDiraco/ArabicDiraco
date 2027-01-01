<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { stripLang } from '$lib/i18n';
  import { href, lang, t } from '$lib/i18n/stores';
  import Icon from '$lib/components/Icon.svelte';
  import SmartSearch from './SmartSearch.svelte';

  import { MENU_TEXTS, pickText, type PublicSettings } from '$lib/siteSettings';

  export let settings: PublicSettings;
  export let member: { displayName: string; avatarUrl: string; unread: number } | null = null;

  let unread = member?.unread ?? 0;

  async function refreshUnread() {
    if (!member || document.hidden) return;
    const res = await fetch($href('/account/unread')).catch(() => null);
    if (res?.ok && !res.redirected) unread = (await res.json()).unread;
  }

  /** On a phone the menu opens under the bar. */
  let menuOpen = false;
  let bar: HTMLElement;

  afterNavigate(({ type }) => {
    menuOpen = false;
    // Opening a chat marks it as read, which the number that came with the page does not know yet.
    if (type !== 'enter' || path.startsWith('/account/messages/')) refreshUnread();
  });
  onMount(() => {
    const timer = setInterval(refreshUnread, 30_000);
    return () => clearInterval(timer);
  });

  $: path = stripLang($page.url.pathname);
  $: logo = settings.logo[$lang];
  $: menu = settings.menu
    .filter((item) => item.on && (!item.members || member))
    .map((item) => ({
      ...item,
      label: pickText(item.label, $lang, MENU_TEXTS[item.id] && $t(MENU_TEXTS[item.id])),
      outside: !item.href.startsWith('/'),
      active: item.href.length > 1 && (path === item.href || path.startsWith(`${item.href}/`))
    }));

  const MORE = [
    { href: '/news', label: 'News' },
    { href: '/about', label: 'About HomeNet' },
    { href: '/contact', label: 'Contact HomeNet' }
  ];
  $: more = MORE.filter((item) => !menu.some((m) => m.href === item.href));
</script>

<svelte:window
  on:keydown={(e) => e.key === 'Escape' && (menuOpen = false)}
  on:click={(e) => menuOpen && !e.composedPath().includes(bar) && (menuOpen = false)}
/>

<header class="ad-topbar" bind:this={bar}>
  <div class="ad-topbar-inner">
    <a href={$href('/')} class="ad-brand" class:ad-brand--ar={$lang === 'ar'} aria-label={$t('HomeNet')}>
      {#if logo}
        <img src={logo} alt={$t('HomeNet')} />
      {:else if $lang === 'ar'}
        <img src="/brand/homenet-arabic-color.svg" alt="هوم نت" width="520" height="190" />
      {:else}
        <img src="/brand/homenet-color.svg" alt="HomeNet" width="652" height="148" />
      {/if}
    </a>

    <div class="ad-search">
      <SmartSearch />
    </div>

    <nav class="ad-nav" aria-label={$t('Main menu')}>
      {#each menu as item (item.id)}
        <a
          href={item.outside ? item.href : $href(item.href)}
          class="ad-nav-link"
          class:active={item.active}
          aria-current={item.active ? 'page' : undefined}>{item.label}</a
        >
      {/each}
    </nav>

    <div class="ad-user">
      {#if member}
        <a href={$href('/submit')} class="ad-mobile-cta ad-mobile-cta--list">{$t('List')}</a>
        <a
          href={$href('/account/messages')}
          class="ad-chat"
          aria-label={unread > 0 ? $t('Messages, {n} new', { n: unread }) : $t('Messages')}
        >
          <Icon name="chat" size={20} />
          {#if unread > 0}<span class="ad-badge">{unread > 9 ? '9+' : unread}</span>{/if}
        </a>
        <a href={$href('/account')} class="user-chip" aria-label={$t('Your account, {name}', { name: member.displayName })}>
          <img src={member.avatarUrl} alt="" width="28" height="28" />
          <span>{member.displayName}</span>
        </a>
      {:else}
        <a href={$href('/login')} class="ad-mobile-cta">{$t('Sign in')}</a>
        <a href={$href('/login')} class="user-btn" aria-label={$t('Log in')}>
          <img src="/icons/user.png" alt="" width="32" height="32" />
        </a>
      {/if}
      <button
        type="button"
        class="ad-menu-btn"
        aria-expanded={menuOpen}
        aria-controls="ad-menu"
        aria-label={$t(menuOpen ? 'Close the menu' : 'Main menu')}
        on:click={() => (menuOpen = !menuOpen)}
      >
        <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
      </button>
    </div>
  </div>

  {#if menuOpen}
    <nav id="ad-menu" class="ad-menu" aria-label={$t('Main menu')}>
      {#each menu as item (item.id)}
        <a href={item.outside ? item.href : $href(item.href)} aria-current={item.active ? 'page' : undefined}>{item.label}</a>
      {/each}
      {#each more as item (item.href)}
        <a href={$href(item.href)} aria-current={path === item.href ? 'page' : undefined}>{$t(item.label)}</a>
      {/each}
    </nav>
  {/if}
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

  .ad-brand {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    flex-shrink: 0;
    text-decoration: none;
  }

  .ad-brand img {
    height: 28px;
    width: auto;
    display: block;
  }

  .ad-brand--ar img {
    height: 46px;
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

  .user-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding-block: 0.2rem;
    padding-inline: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .user-chip span {
    max-width: 9rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ad-chat {
    position: relative;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    color: var(--ad-ink);
    transition: background 140ms ease;
  }

  .ad-chat:hover {
    background: var(--ad-fill);
  }

  .ad-badge {
    position: absolute;
    top: -4px;
    inset-inline-end: -5px;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 999px;
    background: #c04e37;
    color: #ffffff;
    font-size: 0.68rem;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }

  @media (prefers-reduced-motion: no-preference) {
    .ad-badge {
      animation: ad-bump 420ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }
  }

  @keyframes ad-bump {
    from {
      transform: scale(0);
    }
  }

  .user-chip img {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    object-fit: cover;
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

  .user-btn:hover img {
    opacity: 0.85;
  }

  .ad-menu-btn {
    display: none;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .ad-menu {
    display: none;
  }

  @media (max-width: 860px) {
    .ad-topbar-inner {
      flex-wrap: wrap;
      row-gap: 0.625rem;
      padding-block: 0.75rem;
    }

    .ad-search {
      order: 3;
      flex-basis: 100%;
      max-width: none;
      margin: 0;
    }
  }

  @media (max-width: 640px) {
    .ad-topbar-inner {
      position: relative;
      flex-direction: column;
      align-items: stretch;
      flex-wrap: nowrap;
      gap: 0.5rem;
    }

    .ad-brand {
      align-self: flex-start;
    }

    .ad-user {
      position: absolute;
      top: calc(0.75rem - 2px);
      inset-inline-end: var(--gutter);
    }

    .ad-brand--ar ~ .ad-user {
      top: calc(0.75rem + 7px);
    }

    .ad-nav {
      display: none;
    }

    .ad-menu-btn {
      display: grid;
    }

    .ad-menu {
      position: absolute;
      top: 100%;
      inset-inline: 0;
      display: grid;
      padding: 0.25rem var(--gutter) 1rem;
      background: #ffffff;
      border-bottom: 1px solid var(--ad-line);
      animation: ad-drop 180ms ease-out;
    }

    .ad-menu a {
      padding: 0.95rem 0;
      border-bottom: 1px solid var(--ad-line);
      font-family: var(--ad-heading-font);
      font-size: 1.05rem;
      font-weight: 600;
      color: var(--ad-ink);
    }

    .ad-menu a:last-child {
      border-bottom: none;
    }

    .ad-menu a[aria-current] {
      color: var(--hn-action);
    }

    .ad-mobile-cta {
      display: inline-flex;
    }

    .user-chip {
      padding: 0.2rem;
    }

    .user-chip span {
      display: none;
    }
  }

  @media (max-width: 400px) {
    /* The menu has this link too. */
    .ad-mobile-cta--list {
      display: none;
    }
  }

  @keyframes ad-drop {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
  }
</style>
