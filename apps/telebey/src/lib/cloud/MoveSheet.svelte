<script lang="ts">
  import type { CloudFolderNode } from '$lib/server/cloudStore';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import { inOrder, isFile, type Item } from './what';

  export let items: Item[];
  export let tree: CloudFolderNode[];
  /** Gives back an English sentence when it didn't work. */
  export let onmove: (folderHash: string) => Promise<string>;
  export let onclose: () => void;

  let busy = '';
  let error = '';

  $: moving = new Set(items.filter((i) => !isFile(i)).map((i) => i.hash));
  // A folder can't go inside itself, so it isn't on the list, and neither is what's in it.
  $: left = tree.filter((f) => !moving.has(f.hash));
  $: folders = inOrder(left);
  $: homes = new Set(items.map((i) => (isFile(i) ? i.folderHash : i.parentHash)));
  /** Where everything is already. */
  $: here = homes.size === 1 ? [...homes][0] : '';

  async function move(hash: string) {
    busy = hash;
    error = await onmove(hash);
    busy = '';
  }
</script>

<Sheet title={$t('Move to')} {onclose}>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  <div class="cl-card">
    {#each [{ hash: '0', name: $t('Files'), depth: -1 }, ...folders] as f (f.hash)}
      <button type="button" class="cl-row cl-row--icon" disabled={f.hash === here || !!busy} style:padding-inline-start="{1 + Math.min(f.depth + 1, 6) * 1.1}rem" on:click={() => move(f.hash)}>
        <Icon name="folder" />
        <span class="grow" dir="auto">{f.name}{#if f.hash === here}<small>{$t('It’s here now')}</small>{/if}</span>
      </button>
    {/each}
  </div>
  {#if !folders.length}<p class="cl-fine">{$t('You don’t have any other folders yet. Make one first.')}</p>{/if}
</Sheet>

<style>
  .cl-row:disabled { color: var(--muted); cursor: default; }
</style>
