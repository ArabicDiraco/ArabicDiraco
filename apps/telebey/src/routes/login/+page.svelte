<script lang="ts">
  import { l, t, tx } from '$lib/i18n';
  import { onDestroy, onMount } from 'svelte';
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
      label: tx('Sign in with AUTHENTIC'),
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
  <title>{$t('Sign in | {name}', { name: data.site?.name || 'Telebey' })}</title>
  <meta name="robots" content="noindex" />
  {#if data.authenticConfigured}<link rel="preload" as="script" href={WIDGET_SRC} />{/if}
</svelte:head>

<div class="tb-container li">
  <img class="bey" src="/stickers/hello.svg" alt="" width="150" height="150" />
  <section class="li-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>

    <h1>{$t('Sign in to {name}', { name: data.site?.name || 'Telebey' })}</h1>
    <p class="lead">
      {$t('Confirm with your face or fingerprint in the AUTHENTIC app. There’s no password.')}
    </p>

    {#if data.authenticConfigured}
      {#if scriptLoadError}
        <p class="notice notice--err">{$t('Sign-in didn’t load. Reload the page to try again.')}</p>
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
        <strong>{$t('Sign-in isn’t available right now')}</strong>
        <p>{$t('We’re working on it. You can still')} <a class="link" href={$l('/mail')}>{$t('message support')}</a> {$t('or browse')} <a class="link" href={$l('/plans')}>{$t('plans')}</a>.</p>
      </div>
    {/if}
  </section>
</div>

<style>
  .li {
    max-width: 480px;
    padding-block: clamp(2.25rem, 7vw, 4.25rem);
    display: grid;
    gap: 0.75rem;
    justify-items: center;
  }

  .bey {
    width: 136px;
    margin-bottom: -0.85rem;
    position: relative;
    z-index: 1;
  }

  .li-card {
    border: 0;
    border-radius: 28px;
    background: #ffffff;
    box-shadow: 0 18px 48px -22px rgba(15, 23, 42, 0.12);
    width: 100%;
    padding: clamp(2rem, 5vw, 2.75rem);
    display: grid;
    gap: 1.1rem;
    text-align: center;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    margin-bottom: 0.15rem;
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
    line-height: 1.18;
  }

  .lead {
    margin: 0 auto 0.25rem;
    max-width: 34ch;
    line-height: 1.55;
    color: var(--text);
    font-size: 1.02rem;
  }

  .authentic-slot {
    width: 100%;
    margin-block: 0.25rem;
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
    margin: 0.4rem 0 0;
    padding: 1.25rem 1.35rem;
    display: grid;
    gap: 0.85rem;
    text-align: start;
    font-size: 0.96rem;
    line-height: 1.5;
    color: var(--text);
    background: var(--pale);
    border-radius: 18px;
  }

  .steps li {
    counter-increment: step;
    position: relative;
    padding-inline-start: 2.15rem;
    margin: 0;
  }

  .steps li::before {
    content: counter(step);
    position: absolute;
    inset-inline-start: 0;
    top: 0.05rem;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: #ffffff;
    color: var(--ink);
    font-size: 0.88rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }

  .notice {
    padding: 1.1rem 1.25rem;
    border-radius: 16px;
    background: var(--pale);
    text-align: start;
    font-size: 0.98rem;
    color: var(--ink);
  }

  .notice p {
    margin: 0.45rem 0 0;
    color: var(--text);
    line-height: 1.5;
  }

  .notice--err {
    color: var(--error);
    text-align: center;
  }
</style>
