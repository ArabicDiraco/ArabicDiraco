<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import Sticker from '$components/common/Sticker.svelte';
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

  function mountWidget() {
    if (!mountEl || widget || !data.authenticConfigured) return;
    const api = (window as unknown as { AuthenticLogin?: AuthenticGlobal }).AuthenticLogin;
    if (!api) return;
    widget = api.mount(mountEl, {
      label: 'Log in with AUTHENTIC',
      startUrl: `/authentic/start?returnTo=${encodeURIComponent(data.redirectTo)}`,
      statusUrl: '/authentic/status',
      onApproved: (res) => {
        const dest =
          res.redirect && res.redirect.startsWith('/') && !res.redirect.startsWith('//')
            ? res.redirect
            : data.redirectTo || '/';
        window.location.href = dest;
      }
    });
  }

  const WIDGET_SRC = '/authentic-login.js?v=6';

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

<SeoHead title="Sign in" description="Sign in to Arabic Diraco with AUTHENTIC." noIndex={true} />

<section class="login-wrap">
  {#if !data.canLogIn}
    <div class="login-card">
      <Sticker name="hello" size="7.5rem" />
      <h1>You don't need an account</h1>
      <p class="lead">
        {#if data.wanted}{data.wanted} will be there once you can log in, and that is not open yet. Everything else works without it.
        {:else}Logging in is not open yet. You can read, listen and save without it.{/if}
      </p>
      <ul class="without">
        <li><a href="/saved"><strong>Save stories, coins and homes</strong><span>They stay in this browser.</span></a></li>
        <li><a href="/invest"><strong>Practise investing</strong><span>With $10,000 of made-up money.</span></a></li>
        <li><a href="/support"><strong>Ask us something</strong><span>Look up an answer or write to us.</span></a></li>
      </ul>
      <a class="ad-btn" href="/">Go to the front page</a>
    </div>
  {:else}
  <div class="login-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>

    <h1>Sign in to Arabic Diraco</h1>
    <p class="lead">
      {data.authenticConfigured ? 'Confirm with Face ID in the AUTHENTIC app on your phone. No passwords or SMS codes.' : 'Use your DIRACO account.'}
    </p>

    {#if data.authenticConfigured}
      {#if scriptLoadError}
        <p class="notice notice--err">
          Could not load the sign-in widget. Please reload and try again.
        </p>
      {:else}
        <div class="authentic-slot" bind:this={mountEl}></div>
        <ol class="steps">
          <li>Open the AUTHENTIC app on your phone.</li>
          <li>Scan the round AUTHENTIC code, or tap the button on your phone.</li>
          <li>Approve the sign-in with your face or fingerprint.</li>
        </ol>
      {/if}
    {/if}

    {#if data.legacyAuthConfigured}
      {#if data.authenticConfigured}<div class="divider"><span>or</span></div>{/if}
      <a
        href="/auth/login?redirectTo={encodeURIComponent(data.redirectTo)}"
        class="ad-btn ad-btn--outline legacy-btn"
        data-sveltekit-reload
      >
        Sign in with DIRACO account
      </a>
    {/if}

    <p class="help-link">
      <a href="/">← Back to Arabic Diraco</a>
    </p>
  </div>
  {/if}
</section>

<style>
  .login-wrap {
    min-height: calc(100vh - 10rem);
    display: grid;
    place-items: center;
    padding: 3.5rem var(--gutter);
    background: #ffffff;
  }

  .login-card {
    width: 100%;
    max-width: 26rem;
    padding: 2.5rem 2rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    text-align: center;
  }

  .login-card > :global(.sticker) {
    margin-inline: auto;
  }

  .brand-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    margin-bottom: 1.5rem;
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
    font-size: clamp(1.5rem, 3vw, 1.85rem);
    letter-spacing: -0.025em;
    line-height: 1.15;
    color: var(--ad-ink);
  }

  .lead {
    margin: 0.75rem auto 1.75rem;
    max-width: 21rem;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .authentic-slot {
    margin: 0 auto;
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
    margin: 2rem auto 0;
    padding: 1.25rem 1.25rem 0.25rem;
    max-width: 22rem;
    text-align: start;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ad-muted);
    background: var(--ad-fill);
    border-radius: var(--radius-lg);
  }

  .steps li {
    counter-increment: step;
    position: relative;
    padding-inline-start: 2.25rem;
    margin-bottom: 1rem;
  }

  .steps li::before {
    content: counter(step);
    position: absolute;
    inset-inline-start: 0;
    top: 0;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: #ffffff;
    color: var(--ad-ink);
    font-size: 0.8125rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }

  .notice {
    padding: 1rem 1.125rem;
    border-radius: var(--radius-md);
    background: var(--ad-fill);
    border: 1px solid var(--ad-line);
    text-align: start;
    font-size: 0.875rem;
    color: var(--ad-ink);
  }

  .without {
    display: grid;
    gap: 0.625rem;
    margin: 0 0 1.5rem;
    padding: 0;
    list-style: none;
    text-align: start;
  }

  .without a {
    display: grid;
    gap: 0.15rem;
    padding: 0.9rem 1.1rem;
    border-radius: 14px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    text-decoration: none;
  }

  .without a:hover {
    background: var(--ad-fill-hover);
  }

  .without span {
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .notice--err {
    color: var(--ad-error);
    background: var(--ad-error-bg);
    border-color: var(--ad-line);
    text-align: center;
  }

  .divider {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 1.5rem 0 1rem;
    color: var(--ad-muted);
    font-size: 0.8125rem;
  }

  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    border-top: 1px solid var(--ad-line);
  }

  .legacy-btn {
    width: 100%;
    justify-content: center;
  }

  .help-link {
    margin: 1.75rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .help-link a {
    color: var(--ad-ink);
    font-weight: 500;
    text-decoration: none;
  }

  .help-link a:hover {
    text-decoration: underline;
  }
</style>
