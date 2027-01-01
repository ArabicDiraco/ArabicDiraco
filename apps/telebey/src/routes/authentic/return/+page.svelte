<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { onDestroy, onMount } from 'svelte';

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
  let onIphone = false;

  const WIDGET_SRC = '/authentic-login.js?v=6';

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
            : $l('/');
        window.location.href = dest;
      }
    });
  }

  onMount(() => {
    onIphone = /iPhone|iPod|iPad/.test(navigator.userAgent);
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

<svelte:head>
  <title>{$t('Finishing sign in | Telebey')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="tb-container rt">
  <section class="rt-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>
    <h1>{$t('Finishing sign in')}</h1>
    <div class="authentic-slot" bind:this={mountEl}></div>
    {#if onIphone}<a class="btn btn--soft" href="telebey://signin">{$t('Open the Telebey app')}</a>{/if}
    <a class="rt-back" href={$l('/login')}>{$t('Back to sign in')}</a>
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
    border-radius: var(--r-l);
    border: 1.5px solid var(--line);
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
    font-size: 1rem;
    font-weight: 600;
    color: var(--text);
  }

  .rt-back:hover {
    color: var(--ink);
    text-decoration: underline;
  }
</style>
