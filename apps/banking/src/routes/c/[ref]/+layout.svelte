<script lang="ts">
  import { page } from '$app/state';
  import Status from '$lib/components/Status.svelte';
  import { statusLabel, translator, type Key } from '$lib/i18n';

  let { data, children } = $props();
  const t = $derived(translator(data.lang));
  const base = $derived(`/c/${data.customer.reference}`);
  const links = $derived(
    [
      ['', 'nav.overview'],
      ['/activity', 'nav.activity'],
      ['/pay', 'nav.pay'],
      ['/transfers', 'nav.transfers'],
      ['/beneficiaries', 'nav.beneficiaries'],
      ['/cards', 'nav.cards'],
      ...(data.customer.type === 'business' ? [['/team', 'nav.team']] : []),
      ['/notifications', 'nav.notifications'],
      ['/profile', 'nav.profile']
    ] as [string, Key][]
  );
  function current(suffix: string) {
    const p = page.url.pathname;
    return suffix === '' ? p === base : p === base + suffix || p.startsWith(`${base}${suffix}/`);
  }
</script>

<div class="stack">
  <div class="spread">
    <div>
      <p class="ad-kicker">{statusLabel(data.customer.type, data.lang)} · <span class="mono">{data.customer.reference}</span></p>
      <h1 class="ad-title">{data.customer.displayName}</h1>
    </div>
    <div class="row">
      <Status value={data.customer.status} />
      <Status value={data.customer.verificationStatus} />
      <a class="ad-btn ad-btn--outline ad-btn--sm" href="/">{t('nav.switch')}</a>
    </div>
  </div>
  <nav class="ad-tabs sections" aria-label={t('nav.menu')}>
    {#each links as [suffix, key]}
      <a href={base + suffix} aria-current={current(suffix) ? 'page' : undefined}>{t(key)}</a>
    {/each}
  </nav>
  {@render children()}
</div>

<style>
  .sections {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 0.25rem;
  }
  .sections a {
    flex-shrink: 0;
  }
</style>
