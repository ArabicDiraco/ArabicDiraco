<script context="module" lang="ts">
  const files = import.meta.glob<string>('../assets/stickers/*.svg', {
    query: '?raw',
    import: 'default',
    eager: true
  });
</script>

<script lang="ts">
  import type { StickerName } from '$lib/stickers';

  /** HomeNet's own sticker pack; the drawings are in `lib/assets/stickers`. Decorative, so hidden from screen readers. */
  export let name: StickerName;
  /** Any CSS size. */
  export let size = '52px';
</script>

<span class="hn-sticker" style="width:{size};height:{size}" aria-hidden="true">
  {@html files[`../assets/stickers/${name}.svg`]}
</span>

<style>
  .hn-sticker {
    display: block;
    flex-shrink: 0;
  }

  .hn-sticker :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
</style>
