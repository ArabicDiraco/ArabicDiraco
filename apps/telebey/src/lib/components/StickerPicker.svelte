<script lang="ts">
  import { t } from '$lib/i18n';
  import { STICKERS } from '$lib/data/stickers';
  import { stickerCode } from '$lib/stickerText';

  export let onPick: (code: string) => void;
  let open = false;

  function pick(id: string) {
    onPick(stickerCode(id));
    open = false;
  }
</script>

<button type="button" class="btn btn--soft btn--small" aria-expanded={open} on:click={() => (open = !open)}>
  {open ? $t('Close stickers') : $t('Add a sticker')}
</button>
{#if open}
  <div class="tray">
    {#each STICKERS as s}
      <button type="button" aria-label={$t('Add sticker: {name}', { name: $t(s.name) })} title={$t(s.name)} on:click={() => pick(s.id)}>
        <img src="/stickers/{s.id}.svg" alt="" width="72" height="72" />
      </button>
    {/each}
  </div>
{/if}

<style>
  .tray { order: 9; flex-basis: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 0.25rem; padding: 0.6rem; border-radius: var(--r-m); background: #bfe1fc; }
  .tray button { display: grid; place-items: center; padding: 0.2rem; border: 0; border-radius: var(--r-s); background: none; }
  .tray button:hover { background: #fff; }
</style>
