<script lang="ts">
  /**
   * A real screen of the Diraco Pay app (Diro), from the Diro repository's docs/screens.
   * The picture has transparent corners, so the thin outline follows the phone's rounded edge.
   * The parent sets the width; a parent with overflow: hidden and a fixed height crops the bottom.
   */
  export let src: string;
  export let alt: string;
  export let width = 786;
  export let height = 1704;
  export let eager = false;
</script>

<img class="app-screen" {src} {alt} {width} {height} loading={eager ? 'eager' : 'lazy'} decoding="async" />

<style>
  .app-screen {
    display: block;
    width: 100%;
    height: auto;
    filter: drop-shadow(0 0 0.5px rgba(16, 24, 40, 0.45));
  }
</style>
