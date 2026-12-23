<script lang="ts">
  /** The front of a book: its own picture, or one drawn in the house colours with the star of the logo. */
  import { hash, palettes } from '$components/audio/CoverArt.svelte';

  export let title: string;
  export let author = '';
  export let image: string | null | undefined = undefined;

  let failed = false;
  // From 5, so that books next to each other on the shelf mostly get different colours.
  $: colours = palettes[hash(title, 5) % palettes.length];
  $: long = title.length > 26;
</script>

<div class="cover" style="--ground: {colours.bg}; --soft: {colours.a}; --deep: {colours.b}; --letters: {colours.ink}">
  {#if image && !failed}
    <img src={image} alt="" loading="lazy" referrerpolicy="no-referrer" on:error={() => (failed = true)} />
  {:else}
    <svg viewBox="0 0 100 60" aria-hidden="true">
      {#each [46, 32, 18] as r, n}
        <g transform="translate(70 26)" fill={n === 1 ? colours.b : colours.a} stroke={colours.bg} stroke-width="2">
          <rect x={-r / 1.414} y={-r / 1.414} width={r * 1.414} height={r * 1.414} />
          <rect x={-r / 1.414} y={-r / 1.414} width={r * 1.414} height={r * 1.414} transform="rotate(45)" />
        </g>
      {/each}
    </svg>
    <div class="words" aria-hidden="true">
      <p class="title" class:long>{title}</p>
      {#if author}<p class="author">{author}</p>{/if}
    </div>
  {/if}
</div>

<style>
  .cover {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--ground);
    box-shadow: var(--shadow-md);
    container-type: inline-size;
  }

  /* The fold beside the spine */
  .cover::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 4.5%;
    width: 1px;
    background: var(--letters);
    opacity: 0.14;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  svg {
    display: block;
    width: 100%;
    flex: none;
  }

  .words {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: space-between;
    min-height: 0;
    padding: 6cqi 8cqi 8cqi 11cqi;
    color: var(--letters);
  }

  .words p {
    margin: 0;
  }

  .title {
    font-family: var(--ad-heading-font);
    font-size: 13cqi;
    font-weight: 800;
    line-height: 1.08;
    letter-spacing: -0.015em;
    overflow-wrap: break-word;
  }

  .title.long {
    font-size: 10.5cqi;
  }

  .author {
    font-size: 6.6cqi;
    font-weight: 500;
  }
</style>
