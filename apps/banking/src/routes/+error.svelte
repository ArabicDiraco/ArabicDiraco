<script lang="ts">
  import { page } from '$app/state';
  import { translator, type Lang } from '$lib/i18n';

  const t = $derived(translator((page.data.lang ?? 'en') as Lang));
  const message = $derived(
    page.status === 403 ? t('error.forbidden') : page.status === 404 ? t('error.notFound') : page.status === 503 ? t('error.unavailable') : page.error?.message
  );
</script>

<section class="ad-card" style="max-width: 36rem">
  <p class="ad-kicker">{page.status}</p>
  <h1 class="ad-title">{t('error.title')}</h1>
  <p>{message}</p>
  {#if page.error?.code}<p class="muted mono">{page.error.code}</p>{/if}
  <div class="row"><a class="ad-btn ad-btn--outline" href="/">{t('common.back')}</a></div>
</section>
