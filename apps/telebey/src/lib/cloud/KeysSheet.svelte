<script lang="ts">
  import { onMount } from 'svelte';
  import type { CloudApiKeyInfo } from '$lib/server/cloudStore';
  import { t } from '$lib/i18n';
  import { call } from './act';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import { when } from './what';

  /** A key for programs. Only on the page while Admin has this door open. */
  export let onclose: () => void;

  let info: CloudApiKeyInfo | null = null;
  let fresh = '';
  let ready = false;
  let error = '';
  let busy = false;

  onMount(async () => {
    const said = await call('GET', '/apikey');
    info = said.body.key ?? null;
    error = said.error;
    ready = true;
  });
  async function make() {
    busy = true;
    const said = await call('POST', '/apikey', {});
    busy = false;
    error = said.error;
    if (said.ok) { fresh = said.body.apiKey; info = said.body.info; }
  }
  async function remove() {
    busy = true;
    const said = await call('DELETE', '/apikey');
    busy = false;
    error = said.error;
    if (said.ok) { fresh = ''; info = null; }
  }
  $: example = `import { TelebeyCloudClient } from '@telebey/cloud-sdk';\n\nconst cloud = new TelebeyCloudClient({ baseUrl: location.origin, apiKey: '${fresh || 'tbc_…'}' });\nawait cloud.uploadResumable(file, { folderHash: '0' });`;
</script>

<Sheet title={$t('Keys for programs')} {onclose}>
  <p class="cl-fine">{$t('A program with this key can see and change everything in your Cloud. Never put it on a website or give it to somebody else.')}</p>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if fresh}
    <div class="cl-card key"><strong>{$t('Copy it now. We don’t show it again.')}</strong><input class="input" dir="ltr" readonly value={fresh} aria-label={$t('Your key')} on:focus={(e) => e.currentTarget.select()} /></div>
  {/if}
  {#if ready}
    <div class="cl-card">
      {#if info}
        <div class="cl-row cl-row--icon"><Icon name="key" /><span class="grow"><span dir="ltr">{info.keyPrefix}</span><small>{info.blocked ? $t('Blocked') : info.lastUsedAt ? $t('Last used {when}', { when: $when(info.lastUsedAt) }) : $t('Not used yet')}</small></span></div>
        <button type="button" class="cl-row cl-row--icon cl-row--bad" disabled={busy} on:click={remove}><Icon name="trash" /><span class="grow">{$t('Delete this key')}</span></button>
      {/if}
      <button type="button" class="cl-row cl-row--icon" disabled={busy} on:click={make}><Icon name="plus" /><span class="grow">{info ? $t('Make a new key. The old one stops working') : $t('Make a key')}</span></button>
    </div>
    <pre dir="ltr">{example}</pre>
  {/if}
</Sheet>

<style>
  .key { display: grid; gap: 0.6rem; padding: 1rem; }
  pre { margin: 0; padding: 1rem; border-radius: 18px; background: var(--ink); color: #dbe6f5; font-size: 0.82rem; line-height: 1.6; overflow-x: auto; }
</style>
