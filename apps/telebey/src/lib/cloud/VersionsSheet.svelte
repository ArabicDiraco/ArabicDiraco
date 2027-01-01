<script lang="ts">
  import { onMount } from 'svelte';
  import type { CloudFileVersion } from '$lib/server/cloudDropbox';
  import { t } from '$lib/i18n';
  import { call } from './act';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import { size } from './size';
  import { when, type Item } from './what';

  export let item: Item;
  export let onclose: () => void;
  export let onchange: (message: string) => void;

  let versions: CloudFileVersion[] | null = null;
  let error = '';
  let busy = false;

  async function look() {
    const said = await call('GET', `/versions/${item.hash}`);
    if (said.ok) versions = said.body.versions;
    else error = said.error;
  }
  onMount(look);

  async function putBack(v: CloudFileVersion) {
    busy = true;
    const said = await call('POST', `/versions/${item.hash}`, { versionId: v.id });
    busy = false;
    if (!said.ok) return void (error = said.error);
    onchange($t('Version {n} is back.', { n: v.versionNum }));
    await look();
  }
  async function remove(v: CloudFileVersion) {
    busy = true;
    const said = await call('DELETE', `/versions/${item.hash}?versionId=${v.id}`);
    busy = false;
    if (!said.ok) return void (error = said.error);
    onchange('');
    await look();
  }
</script>

<Sheet title={$t('Older versions')} {onclose}>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if versions}
    <ul class="cl-card">
      {#each versions as v (v.id)}
        <li class="cl-row">
          <span class="grow">{v.current ? $t('Version {n}, the one you see now', { n: v.versionNum }) : $t('Version {n}', { n: v.versionNum })}<small>{size(v.sizeBytes)} · {$when(v.createdAt)}</small></span>
          {#if !v.current}
            <button type="button" class="cl-plain" disabled={busy} on:click={() => putBack(v)}>{$t('Put back')}</button>
            <a class="tool" href="/api/telebey/cloud/versions/{item.hash}?versionId={v.id}" aria-label={$t('Download version {n}', { n: v.versionNum })}><Icon name="download" size={22} /></a>
            <button type="button" class="tool" disabled={busy} aria-label={$t('Delete version {n}', { n: v.versionNum })} on:click={() => remove(v)}><Icon name="trash" size={22} /></button>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="cl-fine">{versions.length > 1 ? $t('We keep the last 20. They take up space too.') : $t('Send a file with the same name again, and the old one is kept here.')}</p>
  {:else if !error}
    <p class="cl-fine" role="status">{$t('One moment…')}</p>
  {/if}
</Sheet>

<style>
  .tool { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; margin-inline: -0.35rem; padding: 0; border: 0; background: none; color: var(--deep); }
</style>
