<script lang="ts">
  import { l, lang, localise, path, t } from '$lib/i18n';
  import { PLACES } from '$lib/menu';
  import { browser } from '$app/environment';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { onDestroy, onMount, tick } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { Site } from '@arabicdiraco/sdk';
  import { cartCount } from '$lib/stores/shop';

  export let site: Site | null = null;
  export let user: { displayName: string; username: string } | null = null;

  let isShopMenuOpen = false;
  let isMobileMenuOpen = false;

  $: siteName = site?.name || 'Telebey';
  $: if ($page.url) {
    isShopMenuOpen = false;
    isMobileMenuOpen = false;
  }

  $: if (browser) {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : '';
  }

  onDestroy(() => {
    if (browser) document.body.style.overflow = '';
  });

  function isActive(href: string, currentPath: string): boolean {
    const a = href.toLowerCase();
    const b = currentPath.toLowerCase();
    if (a === '/') return b === '/' || b === '/homenet';
    return b === a || b.startsWith(`${a}/`);
  }

  type UtilSeg = 'personal' | 'business' | 'homenet' | 'community';

  function activeSegment(currentPath: string): UtilSeg {
    const p = currentPath.toLowerCase();
    if (p === '/business' || p.startsWith('/business/') || p === '/company' || p.startsWith('/company/')) return 'business';
    if (p === '/homenet' || p.startsWith('/homenet/')) return 'homenet';
    if (p === '/community' || p.startsWith('/community/')) return 'community';
    return 'personal';
  }

  let pendingSeg: UtilSeg | null = null;
  $: routeSeg = activeSegment($path);
  $: utilSeg = pendingSeg ?? routeSeg;

  let utilNav: HTMLElement | null = null;
  let sliderReady = false;
  let sliderAnimate = false;
  let sliderVisible = false;
  let sliderLeft = 0;
  let sliderWidth = 0;

  async function syncSlider(animate = true) {
    if (!browser || !utilNav) return;
    await tick();
    const target = utilNav.querySelector<HTMLElement>(`a[data-seg="${utilSeg}"]`);
    if (!target || target.offsetWidth === 0) {
      sliderVisible = false;
      return;
    }
    const navRect = utilNav.getBoundingClientRect();
    const elRect = target.getBoundingClientRect();
    sliderAnimate = animate && sliderReady;
    sliderLeft = elRect.left - navRect.left;
    sliderWidth = elRect.width;
    sliderVisible = true;
    if (!sliderReady) {
      requestAnimationFrame(() => {
        sliderReady = true;
      });
    }
  }

  function pickSeg(seg: UtilSeg) {
    if (seg !== utilSeg) pendingSeg = seg;
  }

  afterNavigate(() => {
    pendingSeg = null;
    syncSlider(true);
  });

  $: if (browser && utilNav && utilSeg) {
    void $lang;
    syncSlider(true);
  }

  onMount(() => {
    syncSlider(false);
    document.fonts?.ready?.then(() => syncSlider(false));
  });

  function closeMenus() {
    isShopMenuOpen = false;
  }

  function toggleShopMenu() {
    isShopMenuOpen = !isShopMenuOpen;
  }

  /** The t of the logo, for in the two icons at the top. */
  const T = 'M424 210H514L592 288V640Q592 704 656 704H734V836H640Q424 836 424 622ZM268 404H752V516H268Z';

  $: loginHref = `/login?next=${encodeURIComponent($path === '/login' ? $l('/account') : $path)}`;
</script>

<svelte:window on:click={closeMenus} on:resize={() => syncSlider(false)} on:keydown={(e) => e.key === 'Escape' && (closeMenus(), (isMobileMenuOpen = false))} />

<div class="tb-sticky-top">
<!-- Tier 1: Top Utility Bar (telebey.lovable.app) -->
<div class="tb-util-bar">
  <div class="tb-nav-container tb-util-inner">
    <nav class="tb-util-links" class:slider-ready={sliderReady && sliderVisible} bind:this={utilNav} aria-label={$t('Quick navigation')}>
      {#if sliderVisible}
        <span
          class="tb-util-slider"
          class:animate={sliderAnimate}
          style="transform: translate3d({sliderLeft}px, 0, 0); width: {sliderWidth}px;"
          aria-hidden="true"
        ></span>
      {/if}
      <a href={$l('/')} data-seg="personal" class:active={utilSeg === 'personal'} aria-current={routeSeg === 'personal' ? 'page' : undefined} on:click={() => pickSeg('personal')}>{$t('PERSONAL')}</a>
      <a href={$l('/business')} data-seg="business" class:active={utilSeg === 'business'} aria-current={routeSeg === 'business' ? 'page' : undefined} on:click={() => pickSeg('business')}>{$t('BUSINESS')}</a>
      <a href={$l('/homenet')} data-seg="homenet" class="hide-sm" class:active={utilSeg === 'homenet'} aria-current={routeSeg === 'homenet' ? 'page' : undefined} on:click={() => pickSeg('homenet')}>{$t('HOMENET')}</a>
      <a href={$l('/community')} data-seg="community" class="hide-md" class:active={utilSeg === 'community'} aria-current={routeSeg === 'community' ? 'page' : undefined} on:click={() => pickSeg('community')}>{$t('COMMUNITY')}</a>
    </nav>

    <nav class="tb-util-right" aria-label={$t('Contact and language')}>
      <a href={$l('/cloud')} aria-label={$t('Telebey Cloud')} title={$t('Telebey Cloud')} class="tb-util-icon" class:active={isActive('/cloud', $path)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5.9 21.3A5.4 5.4 0 0 1 3.92 10.88A7.6 7.6 0 0 1 19.08 9.82A5.8 5.8 0 0 1 17.9 21.3Z" />
          <path class="tb-util-t" transform="translate(11.8 13.1) scale(.016) translate(-510 -523)" d={T} />
        </svg>
      </a>
      <a href={$l('/community')} aria-label={$t('Chat & Community')} title={$t('Telebey Community')} class="tb-util-icon">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8.81 18.65A7.97 7.97 0 1 0 5.36 15.19L3.59 20.42Z" stroke="currentColor" stroke-width="1.77" stroke-linejoin="round" />
          <path class="tb-util-t" transform="translate(12.6 11.8) scale(.016) translate(-510 -523)" d={T} />
        </svg>
      </a>
      <a href={$l('/authic')} aria-label={$t('AUTHENTIC')} title={$t('AUTHENTIC')} class="tb-util-icon" class:active={isActive('/authic', $path)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path transform="translate(1.5 1.5) scale(.21)" d="M54.75 6.52 L61.17 13.32 Q63.97 16.28 68.03 16.16 L77.38 15.90 Q84.29 15.71 84.10 22.62 L83.84 31.97 Q83.72 36.03 86.68 38.83 L93.48 45.25 Q98.50 50.00 93.48 54.75 L86.68 61.17 Q83.72 63.97 83.84 68.03 L84.10 77.38 Q84.29 84.29 77.38 84.10 L68.03 83.84 Q63.97 83.72 61.17 86.68 L54.75 93.48 Q50.00 98.50 45.25 93.48 L38.83 86.68 Q36.03 83.72 31.97 83.84 L22.62 84.10 Q15.71 84.29 15.90 77.38 L16.16 68.03 Q16.28 63.97 13.32 61.17 L6.52 54.75 Q1.50 50.00 6.52 45.25 L13.32 38.83 Q16.28 36.03 16.16 31.97 L15.90 22.62 Q15.71 15.71 22.62 15.90 L31.97 16.16 Q36.03 16.28 38.83 13.32 L45.25 6.52 Q50.00 1.50 54.75 6.52Z" />
          <path class="tb-util-t" transform="translate(12 12) scale(.0155) translate(-510 -523)" d={T} />
        </svg>
      </a>
      <span class="tb-lang">
        <a href={localise($path, 'en') + $page.url.search} hreflang="en" lang="en" title="English" aria-current={$lang === 'en' ? 'true' : undefined} data-sveltekit-reload>En</a>
        <span aria-hidden="true">|</span>
        <a href={localise($path, 'ar') + $page.url.search} hreflang="ar" lang="ar" title="العربية" aria-current={$lang === 'ar' ? 'true' : undefined} data-sveltekit-reload>Ar</a>
      </span>
    </nav>
  </div>
</div>

<!-- Tier 2: Main Sticky Header (telebey.lovable.app) -->
<header class="tb-main-header">
  <div class="tb-nav-container tb-header-inner">
    <a href={$l('/')} class="tb-logo-link" draggable="false" aria-label={$t('{siteName} home', { siteName })}>
      {#if site?.logoUrl}
        <img src={site.logoUrl} alt={siteName} class="tb-logo-img" draggable="false" />
      {:else}
        <img src="/brand/telebey-logo.svg" alt={siteName} class="tb-logo-img" width="782" height="189" draggable="false" />
      {/if}
    </a>

    <nav class="tb-center-nav" aria-label={$t('Main navigation')}>
      <a href={$l('/plans')} class="tb-nav-item" class:active={isActive('/plans', $path)}>{$t('Plans')}</a>

      <div class="tb-drop-wrap">
        <button
          type="button"
          class="tb-nav-item tb-nav-trigger"
          class:active={isActive('/shop', $path)}
          class:open={isShopMenuOpen}
          aria-expanded={isShopMenuOpen}
          on:click|stopPropagation={toggleShopMenu}
        >
          <span>{$t('Shop')}</span>
          <svg class="tb-chev" class:open={isShopMenuOpen} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      <a href={$l('/activate')} class="tb-nav-item hide-md" class:active={isActive('/activate', $path)}>{$t('Bring Your Phone')}</a>
      <a href={$l('/help')} class="tb-nav-item" class:active={isActive('/help', $path)}>{$t('Support')}</a>
      <a href={$l('/app')} class="tb-nav-item" class:active={isActive('/app', $path)}>{$t('Get the app')}</a>
    </nav>

    <div class="tb-right-actions">
      <a
        href={user ? $l('/account') : loginHref}
        class="tb-account-btn"
        class:active={isActive('/account', $path) || isActive('/login', $path)}
      >
        <span class="tb-account-label">{user ? user.displayName : $t('My Account')}</span>
      </a>

      <a href={$l('/cart')} class="tb-cart-btn" aria-label={$t('Shopping cart')}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="8" cy="21" r="1" />
          <circle cx="19" cy="21" r="1" />
          <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
        </svg>
        {#if $cartCount > 0}
          <span class="tb-cart-badge">{$cartCount > 9 ? '9+' : $cartCount}</span>
        {/if}
      </a>

      <button
        type="button"
        class="tb-menu-btn"
        class:open={isMobileMenuOpen}
        aria-label={isMobileMenuOpen ? $t('Close menu') : $t('Open menu')}
        aria-expanded={isMobileMenuOpen}
        on:click|stopPropagation={() => (isMobileMenuOpen = !isMobileMenuOpen)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
    </div>
  </div>

  {#if isShopMenuOpen}
    <div
      class="tb-mega"
      role="menu"
      aria-label={$t('Shop menu')}
      tabindex="-1"
      transition:fly={{ y: -8, duration: 190, easing: cubicOut }}
      on:click|stopPropagation
      on:keydown|stopPropagation
    >
      <div class="tb-mega-col">
        <span class="tb-mega-label">{$t('SHOP & DEVICES')}</span>
        <a href={$l('/shop')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('All Devices & Plans')}</strong>
            <small>{$t('Browse phones, 5G routers, eSIMs and gear.')}</small>
          </span>
        </a>

        <a href={$l('/shop?category=Smartphones')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Smartphones')}</strong>
            <small>{$t('Unlocked eSIM-ready phones with fast delivery.')}</small>
          </span>
        </a>

        <a href={$l('/shop?category=Routers')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="14" width="18" height="6" rx="2" /><path d="M7 17h.01M11 17h.01M8.5 10.5a5 5 0 0 1 7 0M6 8a8.5 8.5 0 0 1 12 0" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('5G Routers')}</strong>
            <small>{$t('Plug-and-play HomeNet 5G Wi-Fi routers.')}</small>
          </span>
        </a>

        <a href={$l('/shop?category=Accessories')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Accessories')}</strong>
            <small>{$t('Chargers, cables, earbuds and travel essentials.')}</small>
          </span>
        </a>

        <a href={$l('/wishlist')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Wishlist')}</strong>
            <small>{$t('Saved phones and accessories ready for later.')}</small>
          </span>
        </a>
      </div>

      <div class="tb-mega-col">
        <span class="tb-mega-label">{$t('CONNECTIVITY & LINES')}</span>
        <a href={$l('/plans')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><rect x="8.5" y="11" width="7" height="6" rx="1" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('eSIM Packages')}</strong>
            <small>{$t('UAE, Saudi Arabia, GCC, Europe & global data.')}</small>
          </span>
        </a>

        <a href={$l('/activate')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="3" y="15" width="6" height="6" rx="1" /><path d="M15 15h2v2h-2zm4 0h2v2h-2zm-4 4h2v2h-2zm4 0h2v2h-2z" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Bring Your Phone')}</strong>
            <small>{$t('Install your eSIM QR or switch on a physical SIM.')}</small>
          </span>
        </a>

        <a href={$l('/homenet')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('HomeNet 5G')}</strong>
            <small>{$t('Cable-free 5G internet for apartments and villas.')}</small>
          </span>
        </a>

        <a href={$l('/countries')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Country Coverage')}</strong>
            <small>{$t('Check 4G & 5G partner networks where you fly.')}</small>
          </span>
        </a>

        <a href={$l('/manage-data')} class="tb-mega-item" role="menuitem" on:click={closeMenus}>
          <span class="tb-mega-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
          </span>
          <span class="tb-mega-copy">
            <strong>{$t('Top Up & Data')}</strong>
            <small>{$t('Track live usage and renew active SIM lines.')}</small>
          </span>
        </a>
      </div>

      <div class="tb-mega-side">
        <a href={$l('/plans')} class="tb-mega-card" role="menuitem" on:click={closeMenus}>
          <div class="tb-mega-card-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /></svg>
            <strong>{$t('Telebey eSIM')}</strong>
          </div>
          <p>{$t('Instant QR delivery for UAE, Saudi Arabia & global travel.')}</p>
          <div class="tb-mega-frame">
            <img src="/app/plans-s.webp" alt="" width="240" height="150" loading="lazy" />
          </div>
        </a>

        <a href={$l('/business')} class="tb-mega-card" role="menuitem" on:click={closeMenus}>
          <div class="tb-mega-card-head">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>
            <strong>{$t('Telebey Business')}</strong>
          </div>
          <p>{$t('Order, manage and renew company SIMs in one account.')}</p>
          <div class="tb-mega-frame">
            <img src="/app/data-s.webp" alt="" width="240" height="150" loading="lazy" />
          </div>
        </a>
      </div>
    </div>
  {/if}
</header>
</div>

{#if isMobileMenuOpen}
  <div
    class="tb-mobile-overlay"
    role="dialog"
    aria-modal="true"
    aria-label={$t('Mobile menu')}
    transition:fade={{ duration: 220, easing: cubicOut }}
  >
    <div
      class="tb-mobile-sheet"
      transition:fly={{ y: -24, duration: 280, easing: cubicOut }}
    >
      <div class="tb-mobile-head">
        <a href={$l('/')} class="tb-logo-link" aria-label={$t('{siteName} home', { siteName })} on:click={() => (isMobileMenuOpen = false)}>
          {#if site?.logoUrl}
            <img src={site.logoUrl} alt={siteName} class="tb-logo-img" />
          {:else}
            <img src="/brand/telebey-logo.svg" alt={siteName} class="tb-logo-img" width="782" height="189" />
          {/if}
        </a>

        <button
          type="button"
          class="tb-mobile-close"
          aria-label={$t('Close menu')}
          on:click={() => (isMobileMenuOpen = false)}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <nav class="tb-mobile-links" aria-label={$t('Mobile navigation')}>
        {#each PLACES as item, idx}
          <a
            href={$l(item.href)}
            class="tb-mobile-link"
            class:active={isActive(item.href, $path)}
            style="--delay: {idx * 40}ms"
            on:click={() => (isMobileMenuOpen = false)}
          >
            <img src="/stickers/menu/{item.sticker}.svg" alt="" width="50" height="46" />
            <span>{$t(item.label)}</span>
          </a>
        {/each}
      </nav>

      <div class="tb-mobile-foot">
        <a
          href={user ? $l('/account') : loginHref}
          class="tb-mobile-cta"
          on:click={() => (isMobileMenuOpen = false)}
        >
          {user ? user.displayName : $t('My Account')}
        </a>
      </div>
    </div>
  </div>
{/if}

<style>
  .tb-nav-container {
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding-inline: var(--gutter);
    font-family: 'DM Sans', var(--font-sans);
  }

  /* ── Combined Sticky Top (Mini Utility Bar + Main Header) ── */
  .tb-sticky-top {
    position: sticky;
    top: 0;
    z-index: 50;
    background: #1f242e;
  }

  /* ── Tier 1: Dark Utility Bar ── */
  .tb-util-bar {
    background: #1f242e;
    color: #ffffff;
    padding-top: env(safe-area-inset-top, 0px);
  }

  .tb-util-inner {
    min-height: 44px;
    padding-top: 0.45rem;
    padding-bottom: 0;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.85rem;
    line-height: 1.2rem;
    font-weight: 500;
  }

  .tb-util-links {
    position: relative;
    display: flex;
    align-items: flex-end;
    gap: 0.25rem;
  }

  .tb-util-slider {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 1;
    background: #ffffff;
    border-radius: 10px 10px 0 0;
    pointer-events: none;
    will-change: transform, width;
  }

  .tb-util-slider.animate {
    transition:
      transform 340ms cubic-bezier(0.32, 0.72, 0, 1),
      width 340ms cubic-bezier(0.32, 0.72, 0, 1);
  }

  .tb-util-slider::before,
  .tb-util-slider::after {
    content: '';
    position: absolute;
    bottom: 0;
    width: 10px;
    height: 10px;
    pointer-events: none;
  }

  .tb-util-slider::before {
    left: -10px;
    background: radial-gradient(circle at 0 0, transparent 10px, #ffffff 10.5px);
  }

  .tb-util-slider::after {
    right: -10px;
    background: radial-gradient(circle at 100% 0, transparent 10px, #ffffff 10.5px);
  }

  .tb-util-links a {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    padding: 0.5rem 0.9rem;
    border-radius: 10px 10px 0 0;
    color: rgba(255, 255, 255, 0.88);
    font-weight: 600;
    text-decoration: none;
    letter-spacing: 0.01em;
    transition: color 240ms cubic-bezier(0.32, 0.72, 0, 1), opacity 150ms ease;
    white-space: nowrap;
  }

  .tb-util-links a:not(.active):hover {
    color: #ffffff;
  }

  .tb-util-links a.active {
    color: #1f242e;
  }

  /* SSR / pre-hydration fallback before slider measures */
  .tb-util-links:not(.slider-ready) a.active {
    background: #ffffff;
  }

  .tb-util-links:not(.slider-ready) a.active::before,
  .tb-util-links:not(.slider-ready) a.active::after {
    content: '';
    position: absolute;
    bottom: 0;
    width: 10px;
    height: 10px;
    pointer-events: none;
  }

  .tb-util-links:not(.slider-ready) a.active::before {
    left: -10px;
    background: radial-gradient(circle at 0 0, transparent 10px, #ffffff 10.5px);
  }

  .tb-util-links:not(.slider-ready) a.active::after {
    right: -10px;
    background: radial-gradient(circle at 100% 0, transparent 10px, #ffffff 10.5px);
  }

  .tb-util-right {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding-bottom: 0.5rem;
  }

  .tb-util-icon {
    display: inline-flex;
    /* Easier to touch, without taking more room. */
    padding: 0.5rem;
    margin: -0.5625rem -0.5rem;
    color: #ffffff;
    transition: opacity 150ms ease;
  }
  .tb-util-icon svg { width: 22px; height: 22px; fill: currentColor; }
  .tb-util-icon .tb-util-t { fill: #1f242e; stroke: #1f242e; stroke-width: 64; stroke-linejoin: round; }

  .tb-util-icon:hover {
    opacity: 0.7;
  }

  .tb-util-icon.active {
    color: #00aeff;
  }

  .tb-lang {
    color: #ffffff;
    white-space: nowrap;
  }
  .tb-lang a { display: inline-block; padding: 0.5rem 0.4rem; margin-block: -0.5rem; color: inherit; text-decoration: none; }
  .tb-lang a[aria-current] { font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }

  /* ── Tier 2: Main White Header ── */
  .tb-main-header {
    position: relative;
    background: #ffffff;
    border-bottom: 1px solid #e2e5e9;
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  }

  .tb-header-inner {
    min-height: 72px;
    padding-block: 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .tb-logo-link {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    text-decoration: none;
  }

  .tb-logo-img {
    height: 40px;
    width: auto;
    display: block;
    pointer-events: none;
    -webkit-user-drag: none;
    user-select: none;
  }

  .tb-center-nav {
    display: flex;
    align-items: center;
    gap: 2rem;
  }

  .tb-nav-item {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem 0;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    font-family: 'DM Sans', var(--font-sans);
    font-size: 1rem;
    line-height: 1.5rem;
    font-weight: 500;
    color: #1f242e;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition: color 150ms ease, border-color 150ms ease;
  }

  .tb-nav-item:hover {
    color: #00aeff;
  }

  .tb-nav-item.active {
    color: #0077b3;
    border-bottom-color: #00aeff;
  }

  .tb-right-actions {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-shrink: 0;
  }

  .tb-account-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem 0.35rem;
    border: 0;
    border-radius: 6px;
    background: transparent;
    font-family: 'DM Sans', var(--font-sans);
    font-size: 1rem;
    line-height: 1.5rem;
    font-weight: 500;
    color: #1f242e;
    text-decoration: none;
    cursor: pointer;
    white-space: nowrap;
    transition: color 150ms ease;
  }

  .tb-account-btn:hover,
  .tb-account-btn.active {
    color: #0077b3;
  }

  .tb-chev {
    transition: transform 150ms ease;
  }

  .tb-chev.open {
    transform: rotate(180deg);
  }

  .tb-cart-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    color: #1f242e;
    text-decoration: none;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .tb-cart-btn:hover {
    background: #e5f7ff;
    color: #008bcc;
  }

  .tb-cart-badge {
    position: absolute;
    top: 2px;
    inset-inline-end: 2px;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 999px;
    background: #00aeff;
    color: #ffffff;
    font-size: 0.68rem;
    font-weight: 700;
    line-height: 17px;
    text-align: center;
  }

  /* ── Mega Menu Dropdown ── */
  .tb-drop-wrap {
    position: relative;
  }

  .tb-nav-trigger {
    padding: 0.25rem 0;
    border-bottom: 2px solid transparent;
  }

  .tb-nav-trigger.open {
    color: #0077b3;
  }

  .tb-nav-trigger:focus {
    outline: none;
  }

  .tb-nav-trigger:focus-visible {
    outline: none;
    color: #0077b3;
  }

  .tb-mega {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 60;
    width: min(980px, calc(100vw - 2rem));
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 290px;
    gap: 0.5rem 1.75rem;
    padding: 1.5rem 1.6rem;
    background: #ffffff;
    border: 1px solid rgba(16, 32, 58, 0.08);
    border-radius: 22px;
    box-shadow:
      0 26px 64px -18px rgba(16, 32, 58, 0.22),
      0 4px 16px -4px rgba(16, 32, 58, 0.07);
    font-family: 'DM Sans', var(--font-sans);
  }

  .tb-mega-col {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }

  .tb-mega-label {
    padding: 0.15rem 0.65rem 0.65rem;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #6b7a90;
  }

  .tb-mega-item {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
    padding: 0.65rem 0.7rem;
    border-radius: 13px;
    text-decoration: none;
    color: #1f242e;
    transition: background-color 150ms ease, transform 150ms ease;
  }

  .tb-mega-item:hover {
    background: #f4f8fc;
  }

  .tb-mega-ico {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-top: 1px;
    color: #1f242e;
    transition: color 150ms ease;
  }

  .tb-mega-item:hover .tb-mega-ico {
    color: #0b62c4;
  }

  .tb-mega-copy {
    display: grid;
    gap: 0.18rem;
    min-width: 0;
  }

  .tb-mega-copy strong {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.45rem;
    font-size: 0.94rem;
    font-weight: 700;
    line-height: 1.25;
    color: #10203a;
  }

  .tb-mega-copy small {
    font-size: 0.81rem;
    line-height: 1.35;
    color: #64748b;
  }

  .tb-mega-side {
    display: grid;
    gap: 0.85rem;
    padding-inline-start: 1.35rem;
    border-inline-start: 1px solid #edf1f6;
  }

  .tb-mega-card {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.95rem 1rem 0;
    border-radius: 16px;
    background: #f6f8fb;
    border: 1px solid #ebeff5;
    color: #10203a;
    text-decoration: none;
    overflow: hidden;
    transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease;
  }

  .tb-mega-card:hover {
    background: #eef6ff;
    border-color: #cde6fd;
    transform: translateY(-2px);
  }

  .tb-mega-card-head {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    color: #10203a;
  }

  .tb-mega-card-head strong {
    font-size: 0.92rem;
    font-weight: 700;
  }

  .tb-mega-card p {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.35;
    color: #5a6a80;
  }

  .tb-mega-frame {
    margin-top: 0.55rem;
    height: 108px;
    border-radius: 12px 12px 0 0;
    border: 3px solid #10203a;
    border-bottom: 0;
    background: #ffffff;
    overflow: hidden;
    box-shadow: 0 8px 20px rgba(16, 32, 58, 0.1);
  }

  .tb-mega-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }

  @media (max-width: 1020px) {
    .tb-mega {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      width: min(700px, calc(100vw - 2rem));
    }
    .tb-mega-side {
      display: none;
    }
  }

  .tb-menu-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #1f242e;
    cursor: pointer;
    transition: background-color 160ms ease, color 160ms ease;
  }

  .tb-menu-btn:hover,
  .tb-mobile-close:hover {
    background: #e5f7ff;
    color: #008bcc;
  }

  /* ── Full-screen animated mobile menu ── */
  .tb-mobile-overlay {
    position: fixed;
    inset: 0;
    z-index: 120;
    background: #ffffff;
    display: flex;
    flex-direction: column;
    font-family: 'DM Sans', var(--font-sans);
  }

  .tb-mobile-sheet {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    width: 100%;
    background: #ffffff;
  }

  .tb-mobile-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 var(--gutter);
    min-height: 68px;
    border-bottom: 1px solid #e2e5e9;
    background: #ffffff;
  }

  .tb-mobile-close {
    width: 48px;
    height: 48px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #1f242e;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .tb-mobile-links {
    flex: 1;
    overflow-y: auto;
    padding: 0.5rem var(--gutter);
    display: flex;
    flex-direction: column;
  }

  @keyframes tbItemReveal {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .tb-mobile-link {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.3rem 0;
    border-bottom: 1px solid #f0f2f5;
    font-family: 'Outfit', var(--font-display);
    font-size: 1.55rem;
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.02em;
    color: #1f242e;
    text-decoration: none;
    animation: tbItemReveal 300ms cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--delay, 0ms);
    transition: color 150ms ease, padding-inline-start 180ms ease;
  }

  .tb-mobile-link:last-child {
    border-bottom: 0;
  }

  .tb-mobile-link:hover,
  .tb-mobile-link.active {
    color: #00aeff;
    padding-inline-start: 0.35rem;
  }

  .tb-mobile-foot {
    padding: 1.25rem var(--gutter) calc(1.75rem + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid #e2e5e9;
    background: #ffffff;
    display: grid;
    gap: 1rem;
    animation: tbItemReveal 320ms cubic-bezier(0.22, 1, 0.36, 1) 180ms both;
  }

  .tb-mobile-cta {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 3rem;
    border-radius: 10px;
    background: #1f242e;
    color: #ffffff;
    font-size: 0.95rem;
    font-weight: 600;
    text-decoration: none;
    transition: background-color 150ms ease;
  }

  .tb-mobile-cta:hover {
    background: #00aeff;
  }

  @media (max-width: 1024px) {
    .hide-md {
      display: none !important;
    }

    .tb-center-nav {
      gap: 1.15rem;
    }

    .tb-nav-item,
    .tb-account-btn {
      font-size: 0.9rem;
    }
  }

  @media (max-width: 768px) {
    .hide-sm {
      display: none !important;
    }

    .tb-util-inner {
      font-size: 0.78rem;
      min-height: 42px;
      padding-top: 0.4rem;
    }

    .tb-util-links {
      gap: 0.15rem;
    }

    .tb-util-links a {
      padding: 0.48rem 0.78rem;
    }

    .tb-util-right {
      gap: 0.75rem;
      padding-bottom: 0.46rem;
    }

    .tb-logo-img {
      height: 32px;
    }

    .tb-center-nav {
      display: none;
    }

    .tb-menu-btn {
      display: inline-flex;
    }
  }

  @media (max-width: 768px) {
    .tb-account-btn {
      display: none;
    }
  }
</style>
