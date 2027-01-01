<script lang="ts">
  import AsciiWaveCanvas from '$lib/components/AsciiWaveCanvas.svelte';
  import MountainCanvas from '$lib/components/MountainCanvas.svelte';

  export let dark = false;
  export let still = true;
  export let strength = 1;
  export let focused = false;
  export let pulseCount = 0;
</script>

<div class="stage-frame" class:dark>
  <div class="stage-bg" style:opacity={strength} aria-hidden="true">
    {#if dark}
      <MountainCanvas dark={true} showPlayhead={false} {still} {focused} {pulseCount} />
    {:else}
      <AsciiWaveCanvas {still} {focused} {pulseCount} />
    {/if}
  </div>
  <div class="stage-fg">
    <slot />
  </div>
</div>

<style>
  .stage-frame {
    position: relative;
    overflow: hidden;
    border-radius: 8px;
    border: 1px solid #eceef2;
    background: #ffffff;
    width: 100%;
  }
  .stage-frame.dark {
    border-color: #27272a;
    background: #161616;
  }
  .stage-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }
  .stage-fg {
    position: relative;
    z-index: 1;
    width: 100%;
  }
</style>
