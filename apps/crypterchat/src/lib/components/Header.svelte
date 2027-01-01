<script lang="ts">
  import { onMount } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';
  import type { Site } from '@arabicdiraco/sdk';
  import type { CrypterGlobals } from '$lib/server/crypterStore';
  import {
    connectWalletConnect,
    disconnectWallet
  } from '$lib/walletAuth';

  export let site: Site | null = null;
  export let globals: CrypterGlobals | null = null;
  export let user: App.SessionUser | null = null;

  let mobileOpen = false;
  let searchOpen = false;
  let searchQuery = '';
  let isDark = false;

  let walletConnecting = false;

  const defaultNavLinks = [
    { label: 'Community', href: '/community' },
    { label: 'Docs', href: '/docs/cc/1' },
    { label: 'Explorer', href: '/explorer' },
    { label: 'Blog', href: '/blog' },
    { label: 'Server Hub', href: '/api/key' }
  ];

  const searchItems = [
    { title: 'CDCI X11 Explorer', subtitle: 'Live zero-plaintext message record explorer & transaction lookup', href: '/explorer' },
    { title: 'Community Discussions', subtitle: 'CrypterChat protocol benchmarks, E2EE, and developer threads', href: '/community' },
    { title: 'Documentation (Docu #1–#9)', subtitle: 'Ecosystem overview, ChatScan, CrypterChain, CCDATAJS, Storage', href: '/docs/cc/1' },
    { title: 'Self-Hosted Server Guide', subtitle: 'Prerequisites, Quick Start, Environment Variables, Mobile setup', href: '/docs' },
    { title: 'Server Hub & API Keys', subtitle: 'Generate public/secret keys, allowed IPs, scopes, and request logs', href: '/api/key' },
    { title: 'Own Server Setup', subtitle: 'Configure REST API, WebSocket WSS, ed25519 identity & mTLS', href: '/server' },
    { title: 'ChatScan Telemetry', subtitle: 'Security, live SSE stream, and zero-plaintext ingest lab', href: '/chatscan' },
    { title: 'Zero-Plaintext Privacy Contract', subtitle: 'CS1 commitment formula and live plaintext rejection audit', href: '/privacy' },
    { title: 'Blog & Releases', subtitle: 'Engineering updates, tutorials, and security deep dives', href: '/blog' },
    { title: 'WalletConnect Login', subtitle: 'Sign in directly with WalletConnect QR & 570+ Web3 wallets', href: '/login' }
  ];

  $: siteName = site?.name || 'CrypterChat';
  $: logoSrc = site?.logoUrl || '/crypterchat.svg';
  $: githubUrl = globals?.githubUrl || 'https://github.com/crypterchat/WebApp';
  $: npmUrl = globals?.npmUrl || 'https://www.npmjs.com/package/openpgp';
  $: navLinks =
    Array.isArray(site?.navigation) && site.navigation.length > 0
      ? site.navigation
      : defaultNavLinks;
  $: filteredSearch = searchQuery.trim()
    ? searchItems.filter(
        (item) =>
          item.title.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          item.subtitle.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : searchItems;

  function isLinkActive(href: string, pathname: string): boolean {
    if (href === '/') return pathname === '/';
    if (href.startsWith('/docs/cc')) return pathname.startsWith('/docs/cc') || pathname.startsWith('/docu');
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function toggleTheme() {
    isDark = !isDark;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark);
      try {
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
      } catch {}
    }
  }

  async function handleWalletConnect() {
    if (walletConnecting) return;
    mobileOpen = false;
    walletConnecting = true;
    try {
      const addr = await connectWalletConnect();
      if (addr) {
        await invalidateAll();
      }
    } catch {
      // WalletConnect modal handles user cancellation and errors directly
    } finally {
      walletConnecting = false;
    }
  }

  async function handleDisconnect() {
    await disconnectWallet();
    await fetch('/authentic/logout', { method: 'POST' }).catch(() => {});
    await invalidateAll();
  }

  function closeSearch() {
    searchOpen = false;
    searchQuery = '';
  }

  function navigateTo(href: string) {
    closeSearch();
    mobileOpen = false;
    goto(href);
  }

  onMount(() => {
    isDark = document.documentElement.classList.contains('dark');
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchOpen = !searchOpen;
      } else if (e.key === 'Escape') {
        if (searchOpen) closeSearch();
        if (mobileOpen) mobileOpen = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
</script>

<!-- TOP ANNOUNCEMENT BAR -->
{#if !globals || globals.announcementBar.enabled}
  <div class="topbar">
    {globals?.announcementBar.text || 'CrypterChat Protocol v2 · End-to-End Encrypted Messaging & CDCI X11 Explorer'}
    {#if globals?.announcementBar.linkText && globals?.announcementBar.linkUrl}
      {' · '}
      <a href={globals.announcementBar.linkUrl}>{globals.announcementBar.linkText}</a>
    {/if}
  </div>
{/if}

<!-- MAIN STICKY NAV -->
<nav class="cc-nav-bar" aria-label="Main navigation">
  <div class="nav-inner">
    <div class="nav-left">
      <a href="/" class="logo" aria-label={siteName}>
        <img src={logoSrc} alt={siteName} />
      </a>

      <ul class="nav-links">
        {#each navLinks as link}
          <li>
            <a href={link.href} class:active={isLinkActive(link.href, $page.url.pathname)}>
              {link.label}
            </a>
          </li>
        {/each}
        <li class="wallet-connect-li">
          {#if user}
            <div class="wallet-connected-wrap" style="padding: 3px 6px 3px 10px !important;">
              <a
                href={user.walletAddress ? '/api/key' : '/account'}
                style="display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px; background: transparent; color: inherit; font-family: var(--font-mono); font-size: 12.5px; font-weight: 600;"
                title={user.walletAddress ? `Connected: ${user.walletAddress}` : `Signed in as ${user.displayName}`}
              >
                <span class="wallet-dot-pulse" aria-hidden="true"></span>
                <span>{user.displayName}</span>
              </a>
              <button
                type="button"
                on:click={handleDisconnect}
                title="Disconnect"
                aria-label="Disconnect"
                style="width: 20px; height: 20px; border-radius: 50%; border: none; background: transparent; color: currentColor; display: inline-flex; align-items: center; justify-content: center; opacity: 0.7;"
              >
                ×
              </button>
            </div>
          {:else}
            <button type="button" class="wallet-nav-btn" disabled={walletConnecting} on:click={handleWalletConnect}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
              <span>{walletConnecting ? 'Connecting…' : 'Connect'}</span>
            </button>
          {/if}
        </li>
      </ul>
    </div>

    <div class="nav-right">
      <a
        href={githubUrl}
        target="_blank"
        rel="noopener noreferrer"
        class="nav-icon-btn"
        title="GitHub"
        aria-label="GitHub"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
        </svg>
      </a>

      <a
        href={npmUrl}
        target="_blank"
        rel="noopener noreferrer"
        class="nav-icon-btn"
        title="npm"
        aria-label="npm"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="8" width="18" height="10" rx="1.5" stroke="currentColor" stroke-width="1.8" />
          <path d="M7 18v-6h4v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          <line x1="15" y1="12" x2="15" y2="18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      </a>

      <button
        type="button"
        class="nav-icon-btn theme-toggle"
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label="Toggle theme"
        on:click={toggleTheme}
      >
        {#if isDark}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true">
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
        {/if}
      </button>

      <button type="button" class="search-pill" on:click={() => (searchOpen = true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <span>Search</span>
        <span class="kbd">⌘K</span>
      </button>

      <button
        type="button"
        class="hamburger"
        aria-label="Menu"
        aria-expanded={mobileOpen}
        on:click={() => (mobileOpen = !mobileOpen)}
      >
        <span></span>
        <span></span>
        <span></span>
      </button>
    </div>
  </div>

  <div class="mobile-nav" class:open={mobileOpen}>
    {#each navLinks as link}
      <a href={link.href} on:click={() => (mobileOpen = false)}>
        {link.label}
      </a>
    {/each}
    <a href="/server" on:click={() => (mobileOpen = false)}>Own Server Setup</a>
    <a href="/chatscan" on:click={() => (mobileOpen = false)}>ChatScan Telemetry</a>
    <a href="/privacy" on:click={() => (mobileOpen = false)}>Privacy Contract</a>
    <a href="/docs" on:click={() => (mobileOpen = false)}>Server Guide</a>
    <div class="mobile-wallet-nav-container">
      {#if user}
        <a href="/account" class="wallet-nav-btn mobile" on:click={() => (mobileOpen = false)}>
          {user.displayName} · Account
        </a>
      {:else}
        <button type="button" class="wallet-nav-btn mobile" disabled={walletConnecting} on:click={handleWalletConnect}>
          {walletConnecting ? 'Connecting…' : 'Connect Wallet'}
        </button>
      {/if}
    </div>
    <a href={githubUrl} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
  </div>
</nav>

<!-- SEARCH MODAL -->
{#if searchOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="search-modal-backdrop" on:click={closeSearch}>
    <div class="search-modal-box" role="dialog" aria-modal="true" aria-label="Search CrypterChat" tabindex="-1" on:click|stopPropagation>
      <div class="search-modal-input-bar">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          class="search-modal-input"
          placeholder="Search Explorer, Docs, Community, Server Hub, Blog..."
          bind:value={searchQuery}
          autofocus
        />
        <span class="search-modal-kbd">ESC</span>
        <button type="button" class="search-modal-close" aria-label="Close search" on:click={closeSearch}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div class="search-modal-scroll">
        <div class="search-modal-sec-title">
          {searchQuery.trim() ? 'Results' : 'CrypterChat Pages & Tools'}
        </div>
        {#if filteredSearch.length > 0}
          {#each filteredSearch as item}
            <button type="button" class="search-modal-result-btn" on:click={() => navigateTo(item.href)}>
              <span class="search-modal-result-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </span>
              <span>
                <span class="search-modal-result-title" style="display: block;">{item.title}</span>
                <span class="search-modal-result-sub" style="display: block;">{item.subtitle}</span>
              </span>
            </button>
          {/each}
        {:else}
          <div style="text-align: center; padding: 2rem 1rem; color: #94a3b8; font-size: 13.5px;">
            No results found for "{searchQuery}"
          </div>
        {/if}
      </div>

      <div class="search-modal-footer">
        <span>CrypterChat Quick Search</span>
        <span>Press ESC to close</span>
      </div>
    </div>
  </div>
{/if}
