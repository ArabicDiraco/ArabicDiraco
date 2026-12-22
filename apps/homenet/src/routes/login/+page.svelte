<script lang="ts">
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
        label?: string;
        startUrl?: string;
        statusUrl?: string;
        resume?: boolean;
        onApproved?: (res: { status: string; channel?: string; redirect?: string }) => void;
        onRejected?: (res: { status: string }) => void;
      }
    ) => AuthenticWidgetHandle;
  }

  let mountEl: HTMLDivElement | null = null;
  let widget: AuthenticWidgetHandle | null = null;
  let scriptLoadError = false;

  const WIDGET_SRC = '/authentic-login.js?v=6';

  function mountWidget() {
    if (!mountEl || widget || !data.authenticConfigured) return;
    const api = (window as unknown as { AuthenticLogin?: AuthenticGlobal }).AuthenticLogin;
    if (!api) return;
    widget = api.mount(mountEl, {
      label: $t('Sign in with AUTHENTIC'),
      startUrl: `/authentic/start?returnTo=${encodeURIComponent(data.next)}`,
      statusUrl: '/authentic/status',
      onApproved: (res) => {
        const dest =
          res.redirect && res.redirect.startsWith('/') && !res.redirect.startsWith('//')
            ? res.redirect
            : data.next;
        window.location.href = dest;
      }
    });
  }

  onMount(() => {
    if (!data.authenticConfigured) return;
    const loaded = (window as unknown as { AuthenticLogin?: AuthenticGlobal }).AuthenticLogin;
    if (loaded?.version === '3.1.0') {
      mountWidget();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', mountWidget, { once: true });
      existing.addEventListener('error', () => (scriptLoadError = true), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.addEventListener('load', mountWidget, { once: true });
    script.addEventListener('error', () => (scriptLoadError = true), { once: true });
    document.head.appendChild(script);
  });

  onDestroy(() => {
    widget?.destroy();
    widget = null;
  });
</script>

<svelte:head>
  <title>{$t('Sign in | HomeNet (homenet.ae)')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="hn-container li">
  <section class="ad-card li-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>

    <h1>{$t('Sign in to HomeNet')}</h1>
    <p class="lead">
      {$t('HomeNet uses your AUTHENTIC account from Arabic Diraco. There is no separate password.')}
    </p>

    {#if data.authenticConfigured}
      {#if scriptLoadError}
        <p class="notice notice--err">
          {$t('Could not load the sign in widget. Please reload and try again.')}
        </p>
      {:else}
        <div class="authentic-slot" bind:this={mountEl}></div>
        <ol class="steps">
          <li>{$t('Open the AUTHENTIC app on your phone.')}</li>
          <li>{$t('Scan the round AUTHENTIC code, or tap the button on your phone.')}</li>
          <li>{$t('Approve the sign in with your face or fingerprint.')}</li>
        </ol>
      {/if}
    {:else}
      <div class="notice">
        <strong>{$t('AUTHENTIC is not configured on this server yet')}</strong>
        <p>
          {$t('Set AUTHENTIC_CLIENT_ID, AUTHENTIC_CLIENT_SECRET and SESSION_SECRET in the server environment to enable sign in.')}
        </p>
      </div>
    {/if}

    <ul class="benefits">
      <li>{$t('Save homes and searches')}</li>
      <li>{$t('Chat with sellers and agents')}</li>
      <li>{$t('Sell or rent out your home')}</li>
      <li>{$t('Give your home page your own style')}</li>
    </ul>
  </section>

  <a class="li-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
</div>

<style>
  .li {
    max-width: 520px;
    padding-block: clamp(2rem, 8vw, 4.5rem);
    display: grid;
    gap: 1.25rem;
    justify-items: center;
  }

  .li-card {
    width: 100%;
    padding: clamp(1.5rem, 5vw, 2.5rem);
    display: grid;
    gap: 1rem;
    justify-items: stretch;
    text-align: center;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    margin-bottom: 0.25rem;
  }

  .brand-icon {
    width: 1.875rem;
    height: 1.875rem;
    display: block;
    flex-shrink: 0;
  }

  .wordmark {
    height: 1.3rem;
    width: auto;
    display: block;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.5rem, 3vw, 1.85rem);
  }

  .lead {
    margin: 0 auto 0.5rem;
    max-width: 36ch;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .authentic-slot {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .authentic-slot :global(.authentic) {
    width: 100%;
    margin: 0 auto;
  }

  .steps {
    list-style: none;
    counter-reset: step;
    margin: 0.5rem 0 0;
    padding: 1.15rem 1.25rem 0.25rem;
    text-align: start;
    font-size: 0.92rem;
    line-height: 1.5;
    color: var(--ad-muted);
    background: var(--ad-fill);
    border-radius: var(--radius-lg);
  }

  .steps li {
    counter-increment: step;
    position: relative;
    padding-inline-start: 2.15rem;
    margin-bottom: 0.85rem;
  }

  .steps li::before {
    content: counter(step);
    position: absolute;
    inset-inline-start: 0;
    top: 0;
    width: 1.45rem;
    height: 1.45rem;
    border-radius: 50%;
    background: #ffffff;
    color: var(--ad-ink);
    font-size: 0.8rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }

  .benefits {
    margin: 0.5rem 0 0;
    padding: 0;
    padding-inline-start: 1.15rem;
    text-align: start;
    line-height: 1.65;
    color: var(--ad-text);
    font-size: 0.92rem;
  }

  .benefits li::marker {
    color: var(--hn-panel);
  }

  .notice {
    padding: 1rem 1.125rem;
    border-radius: var(--radius-md);
    background: var(--ad-fill);
    text-align: start;
    font-size: 0.875rem;
    color: var(--ad-ink);
  }

  .notice p {
    margin: 0.45rem 0 0;
    color: var(--ad-muted);
    line-height: 1.5;
  }

  .notice--err {
    color: var(--ad-error, #b91c1c);
    text-align: center;
  }

  .li-back {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--hn-action);
    text-align: center;
  }

  @media (prefers-reduced-motion: no-preference) {
    .li-card {
      animation: hn-rise 500ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
  }
</style>
