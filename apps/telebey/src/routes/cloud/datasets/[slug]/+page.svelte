<script lang="ts">
  import CatalogHub from '$lib/cloud/CatalogHub.svelte';
  import { t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{data.dataset.name} — {$t('Datasets')} | {$t('Telebey Cloud')}</title>
  <meta name="description" content={data.dataset.summary} />
</svelte:head>

<section class="cloud-cat-page">
  <div class="tb-container">
    <CatalogHub
      mode="datasets"
      selectedDataset={data.dataset}
      signedIn={!!data.user}
      userId={data.user?.id ?? ''}
      isAdmin={data.user?.role === 'admin'}
    />
  </div>
</section>

<style>
  .cloud-cat-page {
    padding-block: clamp(2.5rem, 5vw, 4rem);
    min-height: 70vh;
  }
</style>
