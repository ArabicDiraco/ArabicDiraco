<script lang="ts">
  import { t } from '$lib/i18n';
  import PageBand from '$lib/components/PageBand.svelte';

  export let data;
</script>

<svelte:head>
  <title>{data.title} | {data.site?.name ?? 'DIRACO'}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<PageBand kicker={$t('signIn')} title={data.title} subtitle={data.message} />
<div class="ad-main">
  <div class="ad-actions">
    <a class="ad-btn" href="/login">{$t('tryAgain')}</a>
    <a class="ad-link" href="/">{$t('goHome')}</a>
  </div>
</div>
