<script lang="ts" context="module">
  export type Doing = 'save' | 'share' | 'star' | 'rename' | 'move' | 'copy' | 'versions' | 'comments' | 'keep' | 'leave' | 'trash' | 'restore' | 'delete' | 'phone' | 'ask' | 'select';
</script>

<script lang="ts">
  import type { CloudFolderNode } from '$lib/server/cloudStore';
  import { date, t, tx } from '$lib/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  import Pic from './Pic.svelte';
  import Sheet from './Sheet.svelte';
  import { size } from './size';
  import { isFile, type Item } from './what';

  /** Everything you can do with one file or folder, and what we know about it. */
  export let item: Item;
  export let tree: CloudFolderNode[] = [];
  export let doors = { requests: true, phone: true };
  /** This is the folder that is open, so the things in it can be picked from here. */
  export let here = false;
  export let ondo: (what: Doing) => void;
  export let onclose: () => void;

  interface Choice { does: Doing; icon: IconName; label: string; bad?: boolean }
  const pick = (...all: (Choice | false)[]) => all.filter((c): c is Choice => !!c);

  $: own = item.permission === 'owner';
  $: file = isFile(item);
  $: quick = item.trashed
    ? []
    : pick(
        { does: 'save', icon: 'download', label: tx('Download') },
        own && { does: 'share', icon: 'share', label: tx('Share') },
        own && { does: 'star', icon: 'star', label: item.starred ? tx('Not a favourite') : tx('Favourite') },
        !own && file && { does: 'keep', icon: 'folder-plus', label: tx('Save to my Cloud') }
      );
  $: choices = item.trashed
    ? pick({ does: 'restore', icon: 'undo', label: tx('Put it back') }, { does: 'delete', icon: 'trash', label: tx('Delete for good'), bad: true })
    : pick(
        here && { does: 'select', icon: 'check', label: tx('Pick several') },
        item.permission !== 'view' && { does: 'rename', icon: 'pencil', label: tx('Rename') },
        own && { does: 'move', icon: 'move', label: tx('Move') },
        own && file && { does: 'copy', icon: 'copy', label: tx('Make a copy') },
        own && file && { does: 'versions', icon: 'versions', label: tx('Older versions') },
        file && { does: 'comments', icon: 'comment', label: tx('Comments') },
        own && !file && doors.phone && { does: 'phone', icon: 'qr', label: tx('Add photos from a phone') },
        own && !file && doors.requests && { does: 'ask', icon: 'inbox', label: tx('Ask others for files') },
        own ? { does: 'trash', icon: 'trash', label: tx('Move to the trash'), bad: true } : { does: 'leave', icon: 'leave', label: tx('Take off my list'), bad: true }
      );
  $: folder = isFile(item) && own ? tree.find((f) => isFile(item) && f.hash === item.folderHash)?.name : '';
  $: facts = [
    isFile(item) ? `${item.ext.toUpperCase()} · ${size(item.sizeBytes)}` : item.itemCount ? $t('{n} items', { n: item.itemCount }) : $t('Empty'),
    $t('Changed on {day}', { day: $date(item.updatedAt) }),
    folder && $t('In {folder}', { folder }),
    item.from && $t('From {name}', { name: item.from }),
    isFile(item) && item.downloads > 0 && $t('Downloaded {n} times', { n: item.downloads })
  ].filter((x): x is string => !!x);
</script>

<Sheet title={file ? $t('File') : $t('Folder')} {onclose}>
  <div class="top">
    <Pic {item} />
    <div>
      <strong dir="auto">{item.name}</strong>
      {#each facts as fact}<span class="cl-fine">{fact}</span>{/each}
    </div>
  </div>
  {#if quick.length}
    <div class="quick">
      {#each quick as c (c.does)}
        <button type="button" on:click={() => ondo(c.does)}><Icon name={c.icon} filled={c.does === 'star' && item.starred} />{$t(c.label)}</button>
      {/each}
    </div>
  {/if}
  <div class="cl-card">
    {#each choices as c (c.does)}
      <button type="button" class="cl-row cl-row--icon" class:cl-row--bad={c.bad} on:click={() => ondo(c.does)}><Icon name={c.icon} /><span class="grow">{$t(c.label)}</span></button>
    {/each}
  </div>
</Sheet>

<style>
  .top { display: flex; align-items: flex-start; gap: 0.9rem; padding: 0 0.25rem; }
  .top :global(.pic) { width: 4rem; height: 4rem; }
  .top > div { min-width: 0; display: grid; gap: 1px; }
  .top strong { font-size: 1.08rem; line-height: 1.3; overflow-wrap: anywhere; }
  .quick { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 0.6rem; }
  .quick button { display: grid; justify-items: center; align-content: center; gap: 0.3rem; min-height: 4.6rem; padding: 0.6rem 0.4rem; border: 0; border-radius: 18px; background: #fff; color: var(--deep); font-size: 0.92rem; font-weight: 600; line-height: 1.2; }
  .quick button:hover { background: #f8f9fb; }
</style>
