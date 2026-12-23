<script lang="ts" context="module">
  /** The colours of the drawn covers, also for books. */
  export const palettes = [
    { bg: '#dfe7dc', a: '#a9bb9d', b: '#7f9a72', ink: '#5a4a1f' },
    { bg: '#e7dfd3', a: '#d1b48c', b: '#b08d57', ink: '#3d2f14' },
    { bg: '#dbe5f1', a: '#9db8dc', b: '#6295d1', ink: '#121417' },
    { bg: '#e9dcdc', a: '#d4a5a0', b: '#b56b62', ink: '#4a1f1a' },
    { bg: '#d9dee6', a: '#8ea0b8', b: '#4d74a4', ink: '#121417' }
  ];

  export function hash(s: string, from = 0): number {
    let h = from;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }
</script>

<script lang="ts">
  /**
   * Square artwork for podcasts, episodes and radio stations.
   * Uses the real image when there is one; otherwise draws an
   * eight-pointed star in the house colours with the title on it, so lists never show
   * empty grey boxes.
   */
  export let title = '';
  export let image: string | null | undefined = undefined;
  export let round = false;
  export let showTitle = true;
  /** fixed colour set (0-4) instead of one picked from the title */
  export let tone: number | undefined = undefined;
  /** CSS aspect-ratio, e.g. "16 / 10" for news pictures */
  export let ratio = '1';

  $: h = hash(title || 'arabic diraco');
  $: pal = palettes[(tone ?? h) % palettes.length];
  $: flip = h % 2 === 0;
  $: words = (title || '').toUpperCase().split(/\s+/).filter(Boolean);
  $: lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
  let failed = false;
  let lastImage = image;
  $: if (image !== lastImage) {
    lastImage = image;
    failed = false;
  }

  /** An image that already failed before the page came alive fires no error event. */
  function check(img: HTMLImageElement) {
    if (img.complete && img.naturalWidth === 0) failed = true;
  }
</script>

<div class="cover" class:round style="aspect-ratio: {ratio}">
  {#if image && !failed}
    <img src={image} alt="" loading="lazy" referrerpolicy="no-referrer" use:check on:error={() => (failed = true)} />
  {:else}
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="100" height="100" fill={pal.bg} />
      <!-- khatim: two squares turned over each other, cropped differently per title -->
      <g transform="translate({flip ? 24 : 76} {h % 3 === 0 ? 30 : 72})">
        {#each [62, 44, 26] as r, n}
          <g fill={n === 1 ? pal.b : pal.a} stroke={pal.bg} stroke-width="2.5">
            <rect x={-r / 1.414} y={-r / 1.414} width={r * 1.414} height={r * 1.414} />
            <rect x={-r / 1.414} y={-r / 1.414} width={r * 1.414} height={r * 1.414} transform="rotate(45)" />
          </g>
        {/each}
      </g>
    </svg>
    {#if $$slots.icon}
      <span class="cover-icon" style="color: {pal.ink}"><slot name="icon" /></span>
    {:else if showTitle && lines.length}
      <span class="cover-title" style="color: {pal.ink}">
        {#each lines as line}<span>{line}</span>{/each}
      </span>
    {/if}
  {/if}
</div>

<style>
  .cover {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: 0.75rem;
    background: var(--ad-band);
    container-type: inline-size;
  }

  .cover.round {
    border-radius: 50%;
  }

  .cover img,
  .cover svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .cover-title {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 0 10%;
    text-align: center;
    font-family: var(--ad-heading-font);
    font-weight: 800;
    font-size: clamp(0.5rem, 13cqi, 2.75rem);
    line-height: 1.05;
    letter-spacing: 0.02em;
  }

  .cover-icon {
    position: absolute;
    left: 50%;
    top: 50%;
    display: grid;
    place-items: center;
    width: 38%;
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.85);
  }

  .cover-icon :global(svg) {
    width: 50%;
    height: 50%;
  }

  .round .cover-title {
    padding: 0 18%;
  }
</style>
