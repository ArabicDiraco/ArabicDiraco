<script lang="ts">
  import { t } from '$lib/i18n';
  import Drive from '$lib/cloud/Drive.svelte';
  import Welcome from '$lib/cloud/Welcome.svelte';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <meta name="apple-mobile-web-app-title" content="Cloud" />
  <title>{$t('Telebey Cloud')} | Telebey</title>
  <meta name="description" content={$t('Keep your photos and files in Telebey Cloud, send them from your phone and share them.')} />
</svelte:head>

{#if data.cloud}<Drive cloud={data.cloud} me={data.user?.displayName ?? ''} />{:else if data.start}<Welcome start={data.start} />{/if}
