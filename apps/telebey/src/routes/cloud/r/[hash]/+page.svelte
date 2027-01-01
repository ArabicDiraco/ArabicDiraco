<script lang="ts">
  import { onMount } from 'svelte';
  import { date, t } from '$lib/i18n';
  import Guest from '$lib/cloud/Guest.svelte';
  import SendPage from '$lib/cloud/SendPage.svelte';
  import Unlock from '$lib/cloud/Unlock.svelte';
  import type { PageData } from './$types';

  /** Somebody asked for files and sent this page. */
  export let data: PageData;

  let name = '';
  onMount(() => { name = localStorage.getItem('tb_cloud_name') ?? data.user?.displayName ?? ''; });
  const keep = () => localStorage.setItem('tb_cloud_name', name.trim());
  $: open = data.request.state === 'open' ? data.request : null;
</script>

<svelte:head>
  <title>{open?.title ?? $t('Send files')} | Telebey</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if open}
  <Guest title={open.title}>
    <div class="about">
      {#if open.shownName}<p>{$t('{name} asks you for files.', { name: open.shownName })}</p>{/if}
      {#if open.description}<p dir="auto">{open.description}</p>{/if}
      {#if open.deadline}<p class="cl-fine">{$t('Last day {day}', { day: $date(open.deadline) })}</p>{/if}
    </div>
    <label class="field">{$t('Your name')}<input class="input" bind:value={name} on:change={keep} dir="auto" maxlength="60" autocomplete="name" /></label>
    <SendPage headers={{ 'x-request-hash': data.hash }} accept={open.accept} maxFileBytes={open.maxFileBytes} from={() => name.trim()} />
    <p class="cl-fine">{$t('Only the person who asked gets to see what you send.')}</p>
  </Guest>
{:else}
  <Unlock method="PUT" path="/requests/{data.hash}" />
{/if}

<style>
  .about { display: grid; gap: 0.35rem; }
  p { text-align: center; white-space: pre-line; overflow-wrap: anywhere; }
</style>
