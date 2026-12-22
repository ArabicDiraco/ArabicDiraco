<script context="module" lang="ts">
  const files = import.meta.glob<string>('../../homenet/assets/stickers/*.svg', {
    query: '?raw',
    import: 'default',
    eager: true
  });
</script>

<script lang="ts">
  import type { StickerName } from '$lib/homenet/stickers';

  /** HomeNet sticker pack; decorative so hidden from screen readers. */
  export let name: StickerName;
  export let size = '48px';
</script>

<span class="hn-sticker" style="width:{size};height:{size}" aria-hidden="true">
  {@html files[`../../homenet/assets/stickers/${name}.svg`]}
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
