<script lang="ts">
  import Seo from '$lib/components/Seo.svelte';
  import { onDestroy, onMount } from 'svelte';
  import { href, t } from '$lib/i18n/stores';
  import type { PageData } from './$types';

  export let data: PageData;

  interface AuthenticWidgetHandle {
    start: () => void;
    destroy: () => void;
  }

  interface AuthenticGlobal {
    version?: string;
    mount: (
      target: HTMLElement | string,
      options?: {
        resume?: boolean;
        startUrl?: string;
        statusUrl?: string;
        onApproved?: (res: { status: string; channel?: string; redirect?: string }) => void;
      }
    ) => AuthenticWidgetHandle;
  }

  let mountEl: HTMLDivElement | null = null;
  let widget: AuthenticWidgetHandle | null = null;

  function mountWidget() {
    if (!mountEl || widget) return;
    const api = (window as unknown as { AuthenticLogin?: AuthenticGlobal }).AuthenticLogin;
    if (!api) return;
    widget = api.mount(mountEl, {
      resume: true,
      startUrl: '/authentic/start',
      statusUrl: '/authentic/status',
      onApproved: (res) => {
        const dest =
          res.redirect && res.redirect.startsWith('/') && !res.redirect.startsWith('//')
            ? res.redirect
            : data.fallbackRedirect;
        window.location.href = dest;
      }
    });
  }

  const WIDGET_SRC = '/authentic-login.js?v=6';

  onMount(() => {
    if (data.fromApp) return;
    const loaded = (window as unknown as { AuthenticLogin?: AuthenticGlobal }).AuthenticLogin;
    if (loaded?.version === '3.1.0') {
      mountWidget();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', mountWidget, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.addEventListener('load', mountWidget, { once: true });
    document.head.appendChild(script);
  });

  onDestroy(() => {
    widget?.destroy();
    widget = null;
  });
</script>

<Seo title="{$t('Finishing sign in')} | {$t('HomeNet')}" hidden />

<div class="hn-container rt">
  <section class="ad-card rt-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>
    <h1>{$t('Finishing sign in')}</h1>
    {#if data.fromApp}
      <p>{$t('Go back to the HomeNet app to continue.')}</p>
      <a class="ad-btn" href="homenet://signin">{$t('Open the HomeNet app')}</a>
    {:else}
      <div class="authentic-slot" bind:this={mountEl}></div>
    {/if}
    <a class="rt-back" href={$href('/login')}>{$t('Back to sign in')}</a>
  </section>
</div>

<style>
  .rt {
    max-width: 480px;
    padding-block: clamp(2.5rem, 8vw, 4.5rem);
    display: grid;
    justify-items: center;
  }

  .rt-card {
    width: 100%;
    padding: clamp(1.75rem, 5vw, 2.5rem);
    display: grid;
    gap: 1.25rem;
    justify-items: center;
    text-align: center;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
  }

  .brand-icon {
    width: 1.875rem;
    height: 1.875rem;
    display: block;
    flex-shrink: 0;
  }

  .wordmark {
    height: 1.35rem;
    width: auto;
    display: block;
  }

  h1 {
    margin: 0;
    font-size: 1.5rem;
  }

  .authentic-slot {
    width: 100%;
    display: flex;
    justify-content: center;
  }

  .authentic-slot :global(.authentic) {
    width: 100%;
    margin: 0 auto;
  }

  .rt-back {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--hn-action);
  }
</style>
