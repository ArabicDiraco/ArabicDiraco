<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';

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
            : '/';
        window.location.href = dest;
      }
    });
  }

  const WIDGET_SRC = '/authentic-login.js?v=6';

  onMount(() => {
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

<SeoHead title="Finishing sign in" description="Completing AUTHENTIC sign-in." />

<section class="return-wrap">
  <div class="return-card">
    <div class="brand-row" dir="ltr">
      <img src="/authentic/app-icon.svg?v=4" alt="" class="brand-icon" width="30" height="30" />
      <img src="/authentic/wordmark.svg?v=4" alt="AUTHENTIC" class="wordmark" width="160" height="19" />
    </div>
    <h1>Finishing sign in</h1>
    <div class="authentic-slot" bind:this={mountEl}></div>
    <p class="back-link">
      <a href="/auth">Back to sign in</a>
    </p>
  </div>
</section>

<style>
  .return-wrap {
    min-height: calc(100vh - 10rem);
    display: grid;
    place-items: center;
    padding: 3.5rem var(--gutter);
    background: #ffffff;
  }

  .return-card {
    width: 100%;
    max-width: 26rem;
    padding: 2.5rem 2rem;
    border-radius: var(--radius-xl);
    background: #ffffff;
    text-align: center;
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
    margin: 0 0 1.5rem;
    font-size: 1.5rem;
    letter-spacing: -0.025em;
    color: var(--ad-ink);
  }

  .authentic-slot {
    display: flex;
    justify-content: center;
  }

  .authentic-slot :global(.authentic) {
    width: 100%;
    margin: 0 auto;
  }

  .back-link {
    margin: 1.5rem 0 0;
    font-size: 0.875rem;
  }

  .back-link a {
    color: var(--ad-muted);
    text-decoration: none;
  }

  .back-link a:hover {
    color: var(--ad-ink);
    text-decoration: underline;
  }
</style>
