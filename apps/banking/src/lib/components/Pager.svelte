<script lang="ts">
  import { page } from '$app/state';
  import { translator, type Lang } from '$lib/i18n';

  let { current, total, size }: { current: number; total: number; size: number } = $props();
  const t = $derived(translator((page.data.lang ?? 'en') as Lang));
  const pages = $derived(Math.max(1, Math.ceil(total / size)));

  function href(n: number) {
    const u = new URL(page.url);
    u.searchParams.set('page', String(n));
    return `${u.pathname}${u.search}`;
  }
</script>

{#if pages > 1}
  <nav class="row" aria-label={t('common.page')}>
    {#if current > 1}<a class="ad-btn ad-btn--outline ad-btn--sm" href={href(current - 1)}>{t('common.previous')}</a>{/if}
    <span class="muted">{t('common.page')} {current} / {pages}</span>
    {#if current < pages}<a class="ad-btn ad-btn--outline ad-btn--sm" href={href(current + 1)}>{t('common.next')}</a>{/if}
  </nav>
{/if}
