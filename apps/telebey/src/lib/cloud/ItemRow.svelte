<script lang="ts">
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Pic from './Pic.svelte';
  import { about, fileUrl, isFile, when, type Item } from './what';

  /** One file or folder in a list, or as a tile. */
  export let item: Item;
  /** Where a folder leads. */
  export let href = '';
  export let tile = false;
  /** The folder it is in, for lists that go across folders. */
  export let place = '';
  export let selecting = false;
  export let chosen = false;
  /** Something is held above this folder. */
  export let over = false;
  export let onopen: (e: MouseEvent) => void;
  export let onmenu: () => void;
  export let onchoose: () => void;

  $: line = item.trashed ? $t('In the trash since {day}', { day: $when(item.updatedAt) }) : $about(item);
</script>

<!-- The page around it listens to dragging. -->
<li class={tile ? 'tile' : 'cl-row'} class:chosen class:over data-key="{isFile(item) ? 'file' : 'folder'}:{item.hash}" draggable={!selecting && item.permission === 'owner' && !item.trashed}>
  <label class="tick" class:on={selecting}><input type="checkbox" checked={chosen} on:change={onchoose} aria-label={$t('Select {name}', { name: item.name })} /></label>
  <a
    class="main" href={isFile(item) ? fileUrl(item.hash, { save: item.trashed }) : href} draggable="false"
    on:click={(e) => { if (selecting) { e.preventDefault(); onchoose(); } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey) onopen(e); }}
  >
    <span class="look"><Pic {item} fill={tile} /></span>
    <span class="grow">
      <span class="name" dir="auto">{item.name}</span>
      <small>
        {#if item.starred}<Icon name="star" size={14} filled /><span class="sr-only">{$t('Favourite')}</span>{/if}
        {#if item.isShared}<Icon name="people" size={15} /><span class="sr-only">{$t('Shared')}</span>{/if}
        <span>{[line, item.from, place].filter(Boolean).join(' · ')}</span>
      </small>
    </span>
  </a>
  {#if !selecting}<button type="button" class="more" aria-label={$t('More about {name}', { name: item.name })} aria-haspopup="dialog" on:click={onmenu}><Icon name="more" /></button>{/if}
</li>

<style>
  .cl-row { --inset: 4.85rem; min-height: 4.2rem; padding: 0; gap: 0; }
  .cl-row:hover { background: #f8f9fb; }
  .main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.85rem; min-height: 4.2rem; padding: 0.55rem 0 0.55rem 1rem; color: inherit; }
  :global([dir='rtl']) .cl-row .main { padding: 0.55rem 1rem 0.55rem 0; }
  .grow { flex: 1; min-width: 0; }
  .name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
  small { display: flex; align-items: center; gap: 0.3rem; margin-top: 1px; color: var(--muted); font-size: 0.92rem; }
  small > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small :global(svg) { color: var(--deep); }
  .more { flex: none; align-self: stretch; display: grid; place-items: center; width: 3.1rem; padding: 0; border: 0; background: none; color: var(--muted); }
  .more:hover { color: var(--ink); }

  .tick { display: none; place-items: center; }
  .tick.on { display: grid; }
  .cl-row .tick { flex: none; align-self: stretch; width: 2.9rem; margin-inline-end: -1rem; }
  .tick input { width: 1.35rem; height: 1.35rem; margin: 0; accent-color: var(--deep); }
  .chosen, .cl-row.chosen:hover { background: var(--pale); }
  .over { outline: 3px solid var(--blue); outline-offset: -3px; }

  .tile { position: relative; display: flex; flex-direction: column; min-width: 0; border-radius: 20px; background: #fff; overflow: hidden; }
  .tile .main { flex-direction: column; align-items: stretch; gap: 0; padding: 0; }
  .tile .look { aspect-ratio: 4 / 3; display: grid; background: #f7f8fb; }
  .tile .grow { padding: 0.65rem 2.6rem 0.8rem 0.9rem; font-size: 0.98rem; line-height: 1.3; }
  :global([dir='rtl']) .tile .grow { padding: 0.65rem 0.9rem 0.8rem 2.6rem; }
  .tile .name { display: block; text-overflow: ellipsis; white-space: nowrap; }
  .tile .more { position: absolute; inset-inline-end: 0; bottom: 0; height: 3.4rem; width: 2.8rem; }
  .tile .tick { position: absolute; z-index: 1; top: 0.5rem; inset-inline-start: 0.5rem; width: 2rem; height: 2rem; border-radius: 50%; background: rgb(255 255 255 / 0.9); }
  @media (hover: hover) and (pointer: fine) {
    li:hover .tick, li:focus-within .tick { display: grid; }
  }
</style>
