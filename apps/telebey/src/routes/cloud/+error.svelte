<script lang="ts">
  import { page } from '$app/stores';
  import { l, path, t } from '$lib/i18n';
  import Guest from '$lib/cloud/Guest.svelte';
  import Oops from '../+error.svelte';

  /** A link, a code or a page for files that doesn't work any more says so in plain words. Everything else gets the page of the whole site. */
  $: kind = /^\/cloud\/(s|r|drop)\//.exec($path)?.[1];
  $: gone = !!kind && ($page.status === 404 || $page.status === 410);
</script>

<svelte:head>
  {#if gone}
    <title>{$t('Telebey Cloud')} | Telebey</title>
    <meta name="robots" content="noindex, nofollow" />
  {/if}
</svelte:head>

{#if gone}
  <Guest title={kind === 'drop' ? $t('This code doesn’t work any more') : kind === 'r' ? $t('This page is closed') : $t('This link doesn’t work any more')} sticker="no-signal">
    <p>{$t($page.error?.message ?? '')}</p>
    <a class="btn btn--white" href={$l('/cloud')}>{$t('Telebey Cloud')}</a>
  </Guest>
{:else}<Oops />{/if}

<style>
  p { text-align: center; }
  a { justify-self: center; }
</style>
