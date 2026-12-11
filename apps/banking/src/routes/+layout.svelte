<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import { translator } from '$lib/i18n';

  let { data, children } = $props();
  const t = $derived(translator(data.lang));
  const here = $derived(page.url.pathname + page.url.search);
</script>

<svelte:head>
  <title>{t('app.name')} · {t('app.product')}</title>
</svelte:head>

<a class="skip" href="#main">Skip to content</a>

<div class="sandbox" role="note" data-testid="sandbox-banner">
  <strong>SANDBOX</strong>
  <span>{t('sandbox.banner')}</span>
</div>

<header class="top">
  <div class="top-inner">
    <a class="brand" href="/">
      <span class="mark" aria-hidden="true">AD</span>
      <span class="brand-text"><strong>{t('app.name')}</strong><small>{t('app.product')}</small></span>
    </a>
    <div class="tools">
      <form method="POST" action="/prefs">
        <input type="hidden" name="next" value={here} />
        <button class="ad-btn ad-btn--outline ad-btn--sm" name="lang" value={data.lang === 'ar' ? 'en' : 'ar'} lang={data.lang === 'ar' ? 'en' : 'ar'}>
          {t('lang.switch')}
        </button>
        <button class="ad-btn ad-btn--outline ad-btn--sm" name="theme" value={data.theme === 'dark' ? 'light' : 'dark'}>
          {data.theme === 'dark' ? t('theme.light') : t('theme.dark')}
        </button>
      </form>
      {#if data.user}
        <a class="ad-btn ad-btn--outline ad-btn--sm" href="/ops">{t('nav.ops')}</a>
        <form method="POST" action="/logout">
          <button class="ad-btn ad-btn--sm">{t('nav.signout')}</button>
        </form>
      {/if}
    </div>
  </div>
</header>

<main id="main" class="page">
  {@render children()}
</main>

<style>
  .skip {
    position: absolute;
    inset-inline-start: -999px;
  }
  .skip:focus {
    inset-inline-start: 1rem;
    top: 1rem;
    z-index: 10;
    background: var(--ad-card);
    padding: 0.5rem 1rem;
    border-radius: 12px;
  }
  .sandbox {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    justify-content: center;
    flex-wrap: wrap;
    padding: 0.5rem 1.25rem;
    background: var(--ad-warning-bg);
    color: var(--ad-warning);
    font-size: 0.8125rem;
    text-align: center;
  }
  .sandbox strong {
    letter-spacing: 0.08em;
  }
  .top {
    position: sticky;
    top: 0;
    z-index: 5;
    background: var(--ad-page);
    border-bottom: 1px solid var(--ad-line);
  }
  .top-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0.75rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    text-decoration: none;
    color: var(--ad-navy);
  }
  .mark {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 10px;
    background: var(--ad-ink);
    color: var(--ad-on-ink);
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: 0.875rem;
  }
  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.15;
  }
  :global(html[lang='ar']) .brand-text {
    line-height: 1.5;
  }
  .brand-text strong {
    font-family: var(--ad-heading-font);
  }
  .brand-text small {
    color: var(--ad-muted);
    font-size: 0.75rem;
  }
  .tools,
  .tools form {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .page {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 1.5rem 1.25rem 4rem;
  }
  @media (max-width: 640px) {
    .brand-text small {
      display: none;
    }
  }
</style>
