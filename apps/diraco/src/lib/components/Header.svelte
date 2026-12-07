<script lang="ts">
  import { page } from '$app/stores';
  import type { Site } from '@w1/sdk';
  import type { Language } from '$lib/language';

  export let site: Site;
  /** Signed in through the central DIRACO auth platform. */
  export let user: { displayName: string } | null = null;
  export let lang: Language = 'en';

  const languageOptions: { value: Language; label: string; name: string }[] = [
    { value: 'en', label: 'EN', name: 'English' },
    { value: 'ar', label: 'عربي', name: 'العربية' }
  ];

  function isActive(href: string, path: string) {
    if (!href.startsWith('/') || href === '/') return path === href;
    return path === href || path.startsWith(`${href}/`);
  }
</script>

<header class="topbar">
  <div class="topbar-inner">
    <a href="/" class="brand build" style="--i: 0" aria-label="{site.name} home">
      {#if site.logoUrl}
        <img src={site.logoUrl} alt={site.name} class="brand-logo" />
      {:else}
        {#if lang === 'ar'}
          <img src="/brand/diraco-wordmark-ar.svg" alt="درعكو" class="brand-wordmark brand-wordmark--ar" width="172" height="74" />
        {:else}
          <img src="/brand/diraco-wordmark.svg" alt={site.name} class="brand-wordmark" width="377" height="94" />
        {/if}
      {/if}
    </a>

    {#if site.navigation.length}
      <nav class="nav" aria-label="Main">
        {#each site.navigation as link, i}
          {@const active = isActive(link.href, $page.url.pathname)}
          <a href={link.href} class="nav-link build" style="--i: {i + 1}" class:active aria-current={active ? 'page' : undefined}>{link.label}</a>
        {/each}
      </nav>
    {/if}

    <div class="account build" style="--i: {site.navigation.length + 1}">
      <form method="POST" action="/language" class="language" aria-label="Language">
        <input type="hidden" name="redirectTo" value={$page.url.pathname + $page.url.search} />
        {#each languageOptions as option}
          <button type="submit" name="lang" value={option.value} lang={option.value} aria-label={option.name} aria-pressed={lang === option.value} class:current={lang === option.value}>{option.label}</button>
        {/each}
      </form>
      <a href="/search" class="icon-link" class:active={isActive('/search', $page.url.pathname)} aria-label="Search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="20" y1="20" x2="16.2" y2="16.2" /></svg>
      </a>
      {#if user}
        <span class="account-name">{user.displayName}</span>
        <form method="POST" action="/auth/logout">
          <button type="submit" class="nav-link account-link">Sign out</button>
        </form>
      {:else}
        <a href="/login?redirectTo={encodeURIComponent($page.url.pathname)}" class="nav-link account-link" data-sveltekit-reload>Log in</a>
      {/if}
    </div>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 30;
    background: #ffffff;
  }

  .topbar-inner {
    max-width: var(--ad-wide);
    margin: 0 auto;
    padding: 0 1.25rem;
    min-height: 4.5rem;
    display: flex;
    align-items: center;
    gap: 2rem;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    flex-shrink: 0;
    text-decoration: none;
  }

  .brand-logo {
    height: 2.5rem;
    width: auto;
  }

  /* Grey line under the navbar: grows from left to right on page load, together with the items */
  .topbar::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--ad-line);
    box-shadow: 0 1px 2px rgba(14, 42, 63, 0.04);
    transform-origin: left center;
    animation: line-in 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }

  /* Arabic reads right to left, so the line and the items come in from the right */
  :global([dir='rtl']) .topbar::after {
    transform-origin: right center;
  }

  :global([dir='rtl']) .build {
    animation-name: build-in-rtl;
  }

  @keyframes build-in-rtl {
    from {
      opacity: 0;
      transform: translateX(14px);
    }
  }

  @keyframes line-in {
    from {
      transform: scaleX(0);
    }
  }

  /* On page load the navbar builds up from left to right: logo, menu items, then search and Log in */
  .build {
    animation: build-in 0.45s cubic-bezier(0.2, 0.7, 0.2, 1) both;
    animation-delay: calc(var(--i, 0) * 70ms);
  }

  @keyframes build-in {
    from {
      opacity: 0;
      transform: translateX(-14px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .build,
    .topbar::after {
      animation: none;
    }
  }

  .brand-wordmark {
    height: 1.875rem;
    width: auto;
    display: block;
  }

  .brand-wordmark--ar {
    height: 1.75rem;
  }

  .nav {
    display: flex;
    align-items: stretch;
    align-self: stretch;
    gap: 1.5rem;
    margin-inline-start: auto;
  }

  .nav-link {
    display: inline-flex;
    align-items: center;
    padding: 0 0.125rem;
    border-top: 3px solid transparent;
    border-bottom: 3px solid transparent;
    font-family: var(--ad-heading-font);
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-navy);
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.15s ease, border-color 0.15s ease;
  }

  .nav-link:hover {
    color: var(--ad-palm);
  }

  .nav-link.active {
    border-bottom-color: var(--ad-palm);
  }

  .account {
    display: flex;
    align-items: stretch;
    align-self: stretch;
    gap: 0.75rem;
    padding-inline-start: 1.25rem;
    border-inline-start: 1px solid var(--ad-line);
    margin: 0.875rem 0;
  }

  .brand + .account {
    margin-inline-start: auto;
  }

  .icon-link {
    align-self: center;
    width: 2.5rem;
    height: 2.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    color: var(--ad-navy);
  }

  .icon-link:hover,
  .icon-link.active {
    background: var(--ad-band);
    color: var(--ad-palm);
  }

  .icon-link svg {
    width: 1.25rem;
    height: 1.25rem;
  }

  .account form {
    display: flex;
  }

  /* EN | عربي switch */
  .account .language {
    align-self: center;
    align-items: center;
    gap: 0.125rem;
    padding: 0.1875rem;
    border: 1px solid var(--ad-line);
    border-radius: 999px;
  }

  .language button {
    min-width: 2.5rem;
    height: 2rem;
    padding: 0 0.625rem;
    border: 0;
    border-radius: 999px;
    background: none;
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--ad-navy);
    cursor: pointer;
  }

  .language button[lang='ar'] {
    font-family: var(--ad-arabic-font);
    font-size: 0.875rem;
  }

  .language button:hover {
    color: var(--ad-palm);
  }

  .language button.current {
    background: var(--ad-navy);
    color: #ffffff;
  }

  .account-link {
    margin: -0.875rem 0;
    background: none;
    border-left: 0;
    border-right: 0;
    cursor: pointer;
  }

  .account-name {
    align-self: center;
    max-width: 12rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  /* Mobile: logo on top, the links become one swipeable row underneath */
  @media (max-width: 960px) {
    .topbar-inner {
      flex-wrap: wrap;
      row-gap: 0;
      padding-top: 0.625rem;
      min-height: 0;
    }

    .account {
      order: 2;
      margin: 0;
      margin-inline-start: auto;
      padding-inline-start: 0;
      border-inline-start: 0;
      align-self: center;
    }

    .account-link {
      margin: 0;
      min-height: 2.75rem;
    }

    .nav {
      order: 3;
      flex: 0 0 calc(100% + 2.5rem);
      margin: 0.625rem -1.25rem 0;
      padding: 0 1.25rem;
      gap: 1.375rem;
      overflow-x: auto;
      scroll-snap-type: x proximity;
      scroll-padding-inline-start: 1.25rem;
      scrollbar-width: none;
      border-top: 1px solid var(--ad-line);
    }

    .nav::-webkit-scrollbar {
      display: none;
    }

    .nav-link {
      min-height: 2.75rem;
      scroll-snap-align: start;
    }
  }

  @media (max-width: 480px) {
    .brand-logo {
      height: 2.125rem;
    }

    .brand-wordmark {
      height: 1.5rem;
    }

    .brand-wordmark--ar {
      height: 1.375rem;
    }

    .account-name {
      display: none;
    }
  }
</style>
