<script lang="ts">
  import { stickerSrc, type StickerName } from '$lib/stickers';

  export let name: StickerName;
  /** Any CSS length. */
  export let size = '4rem';
  /** Leave empty when the text next to it already says the same. */
  export let alt = '';
  export let lazy = false;
</script>

<img
  class="sticker"
  src={stickerSrc(name)}
  {alt}
  width="144"
  height="144"
  loading={lazy ? 'lazy' : undefined}
  draggable="false"
  style="width: {size}; height: {size}"
/>

<style>
  .sticker {
    display: block;
    flex: none;
    object-fit: contain;
  }
</style>
