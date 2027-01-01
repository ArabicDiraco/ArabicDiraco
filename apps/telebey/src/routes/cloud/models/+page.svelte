<script lang="ts">
  import CatalogHub from '$lib/cloud/CatalogHub.svelte';
  import { t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{$t('AI Models')} — {$t('Telebey Cloud')} | Telebey</title>
  <meta name="description" content={$t('Ready-to-run AI models for IoT, robotics, sensors and analytics in Telebey Cloud.')} />
</svelte:head>

<section class="cloud-cat-page">
  <div class="tb-container">
    <CatalogHub
      mode="models"
      models={data.models}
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
