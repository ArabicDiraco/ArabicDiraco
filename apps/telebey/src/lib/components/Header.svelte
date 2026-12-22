<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/stores';
  import { onDestroy } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { Site } from '@arabicdiraco/sdk';
  import { cartCount } from '$lib/stores/shop';

  export let site: Site | null = null;
  export let user: { displayName: string; username: string } | null = null;

  let isShopMenuOpen = false;
  let isMobileMenuOpen = false;

  const mobileLinks = [
    { label: 'Plans', href: '/plans' },
    { label: 'Shop', href: '/shop' },
    { label: 'Bring Your Phone', href: '/activate' },
    { label: 'HomeNet', href: '/homenet' },
    { label: 'Business', href: '/business' },
    { label: 'Community', href: '/community' },
    { label: 'Support', href: '/find-store' }
  ];

  $: siteName = site?.name || 'Telebey';
  $: path = $page.url.pathname;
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

  function closeMenus() {
    isShopMenuOpen = false;
  }

  function toggleShopMenu() {
    isShopMenuOpen = !isShopMenuOpen;
  }

  $: loginHref = `/login?next=${encodeURIComponent(path === '/login' ? '/account' : path)}`;
</script>

<svelte:window on:click={closeMenus} on:keydown={(e) => e.key === 'Escape' && (closeMenus(), (isMobileMenuOpen = false))} />

<!-- Tier 1: Top Utility Bar (telebey.lovable.app) -->
<div class="tb-util-bar">
  <div class="tb-nav-container tb-util-inner">
    <nav class="tb-util-links" aria-label="Quick navigation">
      <a href="/">PERSONAL</a>
      <a href="/business">BUSINESS</a>
      <a href="/homenet" class="hide-sm">HOMENET</a>
      <a href="/community" class="hide-md">COMMUNITY</a>
    </nav>

    <div class="tb-util-right">
      <a href="/mail" aria-label="Email" title="Telebey Mail" class="tb-util-icon">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      </a>
      <a href="/community" aria-label="Chat & Community" title="Telebey Community" class="tb-util-icon">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
        </svg>
      </a>
      <span class="tb-lang hide-sm">En | Es</span>
    </div>
  </div>
</div>

<!-- Tier 2: Main Sticky Header (telebey.lovable.app) -->
<header class="tb-main-header">
  <div class="tb-nav-container tb-header-inner">
    <a href="/" class="tb-logo-link" aria-label="{siteName} home">
      {#if site?.logoUrl}
        <img src={site.logoUrl} alt={siteName} class="tb-logo-img" />
      {:else}
        <img src="/brand/telebey-logo.svg" alt={siteName} class="tb-logo-img" width="782" height="189" />
      {/if}
    </a>

    <nav class="tb-center-nav" aria-label="Main navigation">
      <a href="/plans" class="tb-nav-item" class:active={isActive('/plans', path)}>Plans</a>

      <div class="tb-drop-wrap">
        <button
          type="button"
          class="tb-nav-item tb-nav-trigger"
          class:active={isActive('/shop', path)}
          aria-expanded={isShopMenuOpen}
          on:click|stopPropagation={toggleShopMenu}
        >
          <span>Shop</span>
          <svg class="tb-chev" class:open={isShopMenuOpen} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {#if isShopMenuOpen}
          <div class="tb-dropdown" role="menu" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
            <a href="/shop" class="tb-drop-link" role="menuitem" on:click={closeMenus}>All Devices &amp; Plans</a>
            <a href="/shop?category=Smartphones" class="tb-drop-link" role="menuitem" on:click={closeMenus}>Smartphones</a>
            <a href="/shop?category=Routers" class="tb-drop-link" role="menuitem" on:click={closeMenus}>5G Routers</a>
            <a href="/shop?category=Accessories" class="tb-drop-link" role="menuitem" on:click={closeMenus}>Accessories</a>
            <a href="/wishlist" class="tb-drop-link" role="menuitem" on:click={closeMenus}>Wishlist</a>
          </div>
        {/if}
      </div>

      <a href="/activate" class="tb-nav-item hide-md" class:active={isActive('/activate', path)}>Bring Your Phone</a>
      <a href="/find-store" class="tb-nav-item" class:active={isActive('/find-store', path)}>Support</a>
    </nav>

    <div class="tb-right-actions">
      <a
        href={user ? '/account' : loginHref}
        class="tb-account-btn"
        class:active={isActive('/account', path) || isActive('/login', path)}
      >
        <span class="tb-account-label">{user ? user.displayName : 'My Account'}</span>
      </a>

      <a href="/cart" class="tb-cart-btn" aria-label="Shopping cart">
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
        aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={isMobileMenuOpen}
        on:click|stopPropagation={() => (isMobileMenuOpen = !isMobileMenuOpen)}
      >
        <span class="tb-burger" aria-hidden="true">
          <span></span>
          <span></span>
          <span></span>
        </span>
      </button>
    </div>
  </div>
</header>

{#if isMobileMenuOpen}
  <div
    class="tb-mobile-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Mobile menu"
    transition:fade={{ duration: 220, easing: cubicOut }}
  >
    <div
      class="tb-mobile-sheet"
      transition:fly={{ y: -24, duration: 280, easing: cubicOut }}
    >
      <div class="tb-mobile-head">
        <a href="/" class="tb-logo-link" aria-label="{siteName} home" on:click={() => (isMobileMenuOpen = false)}>
          {#if site?.logoUrl}
            <img src={site.logoUrl} alt={siteName} class="tb-logo-img" />
          {:else}
            <img src="/brand/telebey-logo.svg" alt={siteName} class="tb-logo-img" width="782" height="189" />
          {/if}
        </a>

        <button
          type="button"
          class="tb-mobile-close"
          aria-label="Close menu"
          on:click={() => (isMobileMenuOpen = false)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      <nav class="tb-mobile-links" aria-label="Mobile navigation">
        {#each mobileLinks as item, idx}
          <a
            href={item.href}
            class="tb-mobile-link"
            class:active={isActive(item.href, path)}
            style="--delay: {idx * 40}ms"
            on:click={() => (isMobileMenuOpen = false)}
          >
            <span>{item.label}</span>
          </a>
        {/each}
      </nav>

      <div class="tb-mobile-foot">
        <a
          href={user ? '/account' : loginHref}
          class="tb-mobile-cta"
          on:click={() => (isMobileMenuOpen = false)}
        >
          {user ? user.displayName : 'My Account'}
        </a>

        <div class="tb-mobile-subfoot">
          <a href="/cart" on:click={() => (isMobileMenuOpen = false)}>
            Cart{$cartCount > 0 ? ` (${$cartCount})` : ''}
          </a>
          <a href="/mail" on:click={() => (isMobileMenuOpen = false)}>Contact</a>
        </div>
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

  /* ── Tier 1: Dark Utility Bar ── */
  .tb-util-bar {
    background: #1f242e;
    color: #ffffff;
  }

  .tb-util-inner {
    min-height: 40px;
    padding-block: 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    font-size: 0.875rem;
    line-height: 1.25rem;
    font-weight: 400;
  }

  .tb-util-links {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .tb-util-links a {
    color: #ffffff;
    text-decoration: none;
    letter-spacing: 0.01em;
    transition: opacity 150ms ease;
    white-space: nowrap;
  }

  .tb-util-links a:hover {
    opacity: 0.7;
  }

  .tb-util-right {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .tb-util-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    transition: opacity 150ms ease;
  }

  .tb-util-icon:hover {
    opacity: 0.7;
  }

  .tb-lang {
    color: #ffffff;
    white-space: nowrap;
  }

  /* ── Tier 2: Sticky White Header ── */
  .tb-main-header {
    position: sticky;
    top: 0;
    z-index: 50;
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
    color: #00aeff;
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
    color: #00aeff;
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
    right: 2px;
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

  /* ── Dropdowns ── */
  .tb-drop-wrap {
    position: relative;
  }

  .tb-dropdown {
    position: absolute;
    top: calc(100% + 0.65rem);
    left: 0;
    z-index: 60;
    min-width: 13.5rem;
    padding: 0.4rem 0;
    background: #ffffff;
    border: 1px solid #e2e5e9;
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(31, 36, 46, 0.12);
  }

  .tb-drop-link {
    display: block;
    width: 100%;
    padding: 0.55rem 1rem;
    border: 0;
    background: transparent;
    font-family: 'DM Sans', var(--font-sans);
    font-size: 0.9rem;
    font-weight: 500;
    text-align: left;
    color: #1f242e;
    text-decoration: none;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .tb-drop-link:hover {
    background: #e5f7ff;
    color: #008bcc;
  }

  .tb-menu-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #1f242e;
    cursor: pointer;
    transition: background-color 160ms ease, color 160ms ease;
  }

  .tb-menu-btn:hover {
    background: #e5f7ff;
    color: #008bcc;
  }

  .tb-burger {
    position: relative;
    width: 20px;
    height: 14px;
    display: block;
  }

  .tb-burger span {
    position: absolute;
    left: 0;
    width: 100%;
    height: 2px;
    border-radius: 999px;
    background: currentColor;
    transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, top 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .tb-burger span:nth-child(1) { top: 0; }
  .tb-burger span:nth-child(2) { top: 6px; }
  .tb-burger span:nth-child(3) { top: 12px; }

  .tb-menu-btn.open .tb-burger span:nth-child(1) {
    top: 6px;
    transform: rotate(45deg);
  }

  .tb-menu-btn.open .tb-burger span:nth-child(2) {
    opacity: 0;
    transform: scaleX(0);
  }

  .tb-menu-btn.open .tb-burger span:nth-child(3) {
    top: 6px;
    transform: rotate(-45deg);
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
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #1f242e;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease;
  }

  .tb-mobile-close:hover {
    background: #f4f5f7;
    color: #00aeff;
  }

  .tb-mobile-links {
    flex: 1;
    overflow-y: auto;
    padding: 1.5rem var(--gutter);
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
    padding: 1rem 0;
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
    transition: color 150ms ease, padding-left 180ms ease;
  }

  .tb-mobile-link:last-child {
    border-bottom: 0;
  }

  .tb-mobile-link:hover,
  .tb-mobile-link.active {
    color: #00aeff;
    padding-left: 0.35rem;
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

  .tb-mobile-subfoot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.9rem;
    font-weight: 500;
    color: #64748b;
  }

  .tb-mobile-subfoot a {
    color: #1f242e;
    text-decoration: none;
  }

  .tb-mobile-subfoot a:hover {
    color: #00aeff;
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
      font-size: 0.75rem;
    }

    .tb-util-links {
      gap: 1rem;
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
