<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import { stickerNames, stickers, type StickerName } from '$lib/stickers';

  const dispatch = createEventDispatcher<{ pick: StickerName; close: void }>();
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && dispatch('close')} />

<div class="tray" id="sticker-tray" role="group" aria-label="Send a sticker">
  {#each stickerNames as name}
    <button type="button" aria-label={stickers[name].label} title={stickers[name].label} on:click={() => dispatch('pick', name)}>
      <Sticker {name} size="100%" />
    </button>
  {/each}
</div>

<style>
  .tray {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(4.75rem, 1fr));
    gap: 0.25rem;
    max-height: 15rem;
    overflow-y: auto;
    padding: 0.5rem 0.75rem;
    border-top: 1px solid var(--ad-line);
    overscroll-behavior: contain;
  }

  button {
    padding: 0.375rem;
    border-radius: var(--radius-md);
  }

  button:hover {
    background: var(--ad-fill);
  }
</style>
