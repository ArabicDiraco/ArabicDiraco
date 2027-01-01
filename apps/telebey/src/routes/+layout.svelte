<script lang="ts">
  import { onMount } from 'svelte';
  import { localise, path, shown, t } from '$lib/i18n';
  import '../app.css';
  import { browser } from '$app/environment';
  import { beforeNavigate, goto, onNavigate } from '$app/navigation';
  import { navigating, page } from '$app/stores';
  import BottomBar from '$lib/components/BottomBar.svelte';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import LiveChatButton from '$lib/components/LiveChatButton.svelte';
  import OfflineSignalScreen from '$lib/components/OfflineSignalScreen.svelte';
  import PageLoaderSkeleton from '$lib/components/PageLoaderSkeleton.svelte';
  import { isCloudApp, provideCloudApp } from '$lib/cloud/app';
  import type { LayoutData } from './$types';

  export let data: LayoutData;

  // Show the shimmer loading skeleton screen when navigating between pages.
  let going = false;
  let timer: ReturnType<typeof setTimeout>;
  $: {
    clearTimeout(timer);
    if ($navigating) timer = setTimeout(() => (going = true), 80);
    else going = false;
  }

  // Without internet or on a poor connection, show Telebey's blue No Signal screen with live Wi-Fi & browser info.
  let offline = false;
  let signalMode: 'offline' | 'poor' = 'offline';
  let offlineDismissed = false;
  let reachable = false;
  let pendingNavUrl: URL | null = null;

  async function probeConnection(timeoutMs = 5500): Promise<'ok' | 'poor' | 'offline'> {
    if (!browser) return 'ok';
    if (!navigator.onLine) return 'offline';
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeoutMs);
    const started = performance.now();
    try {
      const res = await fetch(`/robots.txt?ping=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal
      });
      const ms = performance.now() - started;
      if (!res.ok) return 'poor';
      if (ms > 4000) return 'poor';
      return 'ok';
    } catch {
      return navigator.onLine ? 'poor' : 'offline';
    } finally {
      clearTimeout(t);
    }
  }

  async function look() {
    const result = await probeConnection();
    if (result === 'ok') {
      reachable = true;
      offline = false;
      offlineDismissed = false;
      if (pendingNavUrl) {
        const dest = pendingNavUrl;
        pendingNavUrl = null;
        goto(dest);
      }
      return;
    }
    reachable = false;
    signalMode = result;
    offline = true;
    offlineDismissed = false;
  }

  function isConnectionVeryPoor(): boolean {
    if (!browser) return false;
    const nav = navigator as Navigator & {
      connection?: { effectiveType?: string; rtt?: number; downlink?: number };
    };
    const c = nav.connection;
    if (!c) return false;
    return (
      c.effectiveType === 'slow-2g' ||
      (typeof c.rtt === 'number' && c.rtt >= 1200) ||
      (typeof c.downlink === 'number' && c.downlink === 0)
    );
  }

  beforeNavigate(async (nav) => {
    if (nav.willUnload || !nav.to) return;
    if (!navigator.onLine || isConnectionVeryPoor()) {
      nav.cancel();
      pendingNavUrl = nav.to.url;
      await look();
    }
  });

  // Register Service Worker so even a hard refresh / new tab without internet shows Telebey's No Signal page
  onMount(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        /* ignore if browser blocks SW in private mode */
      });
    }
    if (!navigator.onLine) {
      void look();
    }
    const nav = navigator as Navigator & { connection?: EventTarget };
    const onConnChange = () => {
      if (!navigator.onLine || isConnectionVeryPoor()) void look();
    };
    nav.connection?.addEventListener?.('change', onConnChange);
    return () => {
      nav.connection?.removeEventListener?.('change', onConnChange);
    };
  });

  // A link within a page glides there. A new page just opens at its top.
  onNavigate(() => {
    const root = document.documentElement.style;
    root.scrollBehavior = 'auto';
    return () => (root.scrollBehavior = '');
  });

  // Telebey Cloud has its own bar for members, and nothing in the way for somebody who got a link.
  $: inCloud = $path === '/cloud' || $path.startsWith('/cloud/');
  $: cloudBar = $path === '/cloud' && !!data.user;
  // Opened from its own icon on a phone, it has the whole screen.
  const first = $page.url.searchParams.has('app');
  const app = provideCloudApp(first);
  onMount(() => { $app = isCloudApp(first); });
  $: alone = $app && inCloud;
  // Cloud has its own icon and name on a home screen. The server does this for the first page, and here it goes along to the next.
  function dress(cloud: boolean, app: boolean) {
    const set = (what: string, name: string, value: string) => document.head.querySelector(what)?.setAttribute(name, value);
    set('link[rel=manifest]', 'href', cloud ? '/cloud.webmanifest' : '/site.webmanifest');
    set('link[rel=apple-touch-icon]', 'href', cloud ? '/cloud-touch-icon.png' : '/apple-touch-icon.png?v=3');
    set('meta[name=theme-color]', 'content', app ? '#f2f2f7' : '#1f242e');
    const topBg = app ? '#f2f2f7' : '#1f242e';
    document.documentElement.style.backgroundColor = topBg;
    document.body.style.backgroundColor = topBg;
  }
  $: if (browser) dress(inCloud, alone);

  // Paying and signing in need all the room there is.
  $: bar = $shown('home.bar') && !/^\/(cart|login|authentic)(\/|$)/.test($path) && !cloudBar && !$path.startsWith('/cloud/');

  // View-only media protection: block right-click Save/Copy, drag-to-desktop, and Cmd/Ctrl+S on site images & logos.
  function blockMediaMenu(e: MouseEvent) {
    const el = e.target as HTMLElement | null;
    if (el?.closest('img, picture, video, svg, canvas, .tb-logo-link')) e.preventDefault();
  }
  function blockMediaDrag(e: DragEvent) {
    const el = e.target as HTMLElement | null;
    if (el?.closest('img, picture, video, svg, .tb-logo-link')) e.preventDefault();
  }
  function blockSaveShortcut(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') e.preventDefault();
  }
</script>

<svelte:head>
  <meta property="og:site_name" content="Telebey" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="{$page.url.origin}{$page.url.pathname}" />
  <meta property="og:image" content="{$page.url.origin}/share.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="alternate" hreflang="en" href="{$page.url.origin}{localise($path, 'en')}" />
  <link rel="alternate" hreflang="ar" href="{$page.url.origin}{localise($path, 'ar')}" />
  <link rel="canonical" href="{$page.url.origin}{$page.url.pathname}" />
</svelte:head>

<svelte:window
  on:offline={look}
  on:online={look}
  on:contextmenu={blockMediaMenu}
  on:dragstart={blockMediaDrag}
  on:keydown={blockSaveShortcut}
/>

<a class="skip" href="#main">{$t('Skip to content')}</a>
<div class="tb-shell" class:bar class:cloud-bar={cloudBar} class:alone>
  {#if !alone}<Header site={data.site} user={data.user} />{/if}
  <main id="main" class="tb-main" tabindex="-1">
    {#if going}<PageLoaderSkeleton />{/if}
    <slot />
  </main>
  {#if !alone}<Footer navigation={data.navigation} site={data.site} diracoUrl={data.diracoUrl} />{/if}
  {#if !alone && !inCloud}<LiveChatButton user={data.user} />{/if}
  {#if bar}<BottomBar />{/if}
</div>
{#if going}<div class="going" role="progressbar" aria-label={$t('Loading')}></div>{/if}
<OfflineSignalScreen
  open={offline && !offlineDismissed}
  mode={signalMode}
  onRetry={look}
  onDismiss={() => (offlineDismissed = true)}
/>
<div class="offline" role="status">
  {#if offline && offlineDismissed}
    <p>{$t('No internet. This page stays open until you’re back online.')}</p>
  {/if}
</div>

<style>
  .tb-shell { min-height: 100vh; display: flex; flex-direction: column; }
  .tb-main { position: relative; flex: 1; background: var(--paper); }
  .tb-main:focus { outline: none; }
  .going { position: fixed; z-index: 130; top: 0; inset-inline: 0; height: 3px; background: var(--blue); transform-origin: 0 0; animation: going 9s cubic-bezier(0.1, 0.7, 0.2, 1) both; }
  :global([dir='rtl']) .going { transform-origin: 100% 0; }
  @keyframes going { from { transform: scaleX(0); } to { transform: scaleX(0.95); } }
  .offline { position: fixed; z-index: 45; inset-inline: 1rem; bottom: max(1rem, env(safe-area-inset-bottom)); display: grid; justify-items: center; pointer-events: none; }
  .offline p { padding: 0.75rem 1.1rem; border-radius: var(--r-m); background: var(--ink); color: #fff; font-weight: 600; text-align: center; }
  @media (max-width: 768px) {
    .bar :global(.tb-footer) { padding-bottom: 7rem; }
    .bar ~ .offline { bottom: 6rem; }
  }
  .alone { padding-top: env(safe-area-inset-top); background: #f2f2f7; }
  @media (max-width: 860px) {
    .cloud-bar :global(.tb-footer), .cloud-bar.alone { padding-bottom: 7rem; }
    .cloud-bar ~ .offline { bottom: 6rem; }
  }
</style>
