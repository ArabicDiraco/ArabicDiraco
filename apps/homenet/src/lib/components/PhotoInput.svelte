<script lang="ts">
  import { t } from '$lib/i18n/stores';

  /** Form field name; the chosen photos are submitted under it. */
  export let name: string;
  export let max = 8;
  /** Largest side in pixels after shrinking. */
  export let size = 1920;

  let input: HTMLInputElement;
  let previews: string[] = [];
  let busy = false;

  /** Phone photos are shrunk before sending. This also drops the place and camera details stored in them. */
  async function shrink(file: File): Promise<File> {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  }

  async function choose() {
    busy = true;
    const files = await Promise.all([...(input.files ?? [])].slice(0, max).map(shrink));
    const chosen = new DataTransfer();
    files.forEach((file) => chosen.items.add(file));
    input.files = chosen.files;
    previews.forEach(URL.revokeObjectURL);
    previews = files.map((file) => URL.createObjectURL(file));
    busy = false;
  }
</script>

<div class="ph">
  <label class="ph-drop">
    <input bind:this={input} type="file" {name} accept="image/jpeg,image/png,image/webp" multiple={max > 1} on:change={choose} />
    <span>{$t(busy ? 'Preparing photos…' : max > 1 ? 'Choose photos' : 'Choose a photo')}</span>
  </label>
  {#each previews as src}
    <img {src} alt="" />
  {/each}
</div>

<style>
  .ph {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }

  .ph-drop {
    position: relative;
    display: grid !important;
    place-items: center;
    min-height: 76px;
    padding: 0.75rem 1.25rem;
    border: 1.5px dashed #cfd1d6;
    border-radius: 12px;
    color: var(--ad-ink) !important;
    font-size: 0.88rem !important;
    font-weight: 600 !important;
    cursor: pointer;
    transition: border-color 140ms ease, background 140ms ease;
  }

  .ph-drop:hover,
  .ph-drop:focus-within {
    border-color: var(--hn-action);
    background: var(--ad-fill);
  }

  .ph-drop input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }

  img {
    width: 100px;
    height: 76px;
    border-radius: 12px;
    object-fit: cover;
  }

  @media (prefers-reduced-motion: no-preference) {
    img {
      animation: hn-rise 300ms ease-out both;
    }
  }
</style>
