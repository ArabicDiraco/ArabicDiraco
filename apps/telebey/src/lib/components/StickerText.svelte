<script lang="ts">
  import { t } from '$lib/i18n';
  import { splitStickers } from '$lib/stickerText';

  /** Member text with :sticker: codes shown as stickers. Text is never rendered as HTML. */
  export let text: string;
  $: parts = splitStickers(text);
</script>

<div class="msg">
  {#each parts as part}
    {#if part.sticker}
      <img src="/stickers/{part.sticker.id}.svg" alt={$t(part.sticker.alt)} width="132" height="132" loading="lazy" />
    {:else}
      <p dir="auto">{part.text}</p>
    {/if}
  {/each}
</div>

<style>
  .msg { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  p { flex-basis: 100%; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); }
</style>
