<script lang="ts">
  import { page } from '$app/state';
  import { translator, type Key } from '$lib/i18n';

  let { data, children } = $props();
  const t = $derived(translator(data.lang));
  const links: [string, Key][] = [
    ['/ops', 'nav.overview'],
    ['/ops/customers', 'nav.customers'],
    ['/ops/cases', 'nav.cases'],
    ['/ops/transfers', 'nav.transfers'],
    ['/ops/ledger', 'nav.ledger']
  ];
  const current = (href: string) => (href === '/ops' ? page.url.pathname === '/ops' : page.url.pathname.startsWith(href));
</script>

<div class="stack">
  <div>
    <p class="ad-kicker">{t('app.name')}</p>
    <h1 class="ad-title">{t('ops.title')}</h1>
    <p class="ad-lead">{t('ops.lead')}</p>
  </div>
  <nav class="ad-tabs" aria-label={t('nav.menu')}>
    {#each links as [href, key]}<a {href} aria-current={current(href) ? 'page' : undefined}>{t(key)}</a>{/each}
  </nav>
  {@render children()}
</div>
