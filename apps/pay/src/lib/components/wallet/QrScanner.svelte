<script lang="ts">
  import { createEventDispatcher, onDestroy } from 'svelte';
  import { decodeFile, startCameraScan } from '$lib/wallet/qr';

  /** Scan a payment QR code with the camera, or read one from a picture. Emits `code` with the text. */
  const dispatch = createEventDispatcher<{ code: string; close: void }>();
  let video: HTMLVideoElement;
  let stop: (() => void) | null = null;
  let error = '';
  let scanning = false;

  async function camera() {
    error = '';
    try {
      scanning = true;
      stop = await startCameraScan(video, (text) => {
        scanning = false;
        dispatch('code', text);
      });
    } catch {
      scanning = false;
      error = 'The camera is not available. Allow camera access, or choose a picture of the code.';
    }
  }
  async function picture(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    error = '';
    const text = await decodeFile(file).catch(() => null);
    if (text) dispatch('code', text);
    else error = 'No QR code found in that picture.';
  }
  onDestroy(() => stop?.());
</script>

<div class="bk-panel wl-stack" role="dialog" aria-label="Scan a QR code">
  <!-- svelte-ignore a11y-media-has-caption -->
  <video bind:this={video} hidden={!scanning} style="width:100%;border-radius:12px;background:#000"></video>
  {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
  <div class="wl-actions">
    {#if !scanning}<button type="button" class="btn btn--sm" on:click={camera}>Use camera</button>{/if}
    <label class="btn btn--secondary btn--sm">Choose picture<input type="file" accept="image/*" hidden on:change={picture} /></label>
    <button type="button" class="wl-link" on:click={() => { stop?.(); dispatch('close'); }}>Cancel</button>
  </div>
</div>
