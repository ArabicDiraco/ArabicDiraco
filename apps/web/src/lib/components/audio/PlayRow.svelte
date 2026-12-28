<script lang="ts">
  import CoverArt from './CoverArt.svelte';
  import { playbackController, playerStore, type PlayableTrack } from '$lib/stores/player';

  /** One thing to hear in a list: its picture, name, a line of details and a button that plays it. */
  export let title: string;
  export let href: string | undefined = undefined;
  export let image: string | null | undefined = undefined;
  /** Who made it, on a line of its own. */
  export let by = '';
  /** What is known about it; empty ones are left out. */
  export let details: (string | null | undefined | false)[] = [];
  export let track: PlayableTrack;
  /** What plays after it. */
  export let queue: PlayableTrack[] | undefined = undefined;
  /** For a part of something whose picture is already on the page. */
  export let number: number | undefined = undefined;
  /** Long names of episodes may take two lines. */
  export let wrap = false;

  $: shown = details.filter(Boolean) as string[];
  $: current = $playerStore.currentTrack?.id === track.id;
  $: on = current && $playerStore.isPlaying;

  function play() {
    if (current) playbackController.togglePlay();
    else playbackController.playTrack(track, queue ?? [track]);
  }
</script>

<li class="au-row" class:current>
  {#if number !== undefined}
    <span class="number" aria-hidden="true">{number}</span>
  {:else}
    <div class="au-row-art"><CoverArt {title} {image} size={180} showTitle={title.length < 25} /></div>
  {/if}
  <div class="au-row-main">
    <h3 class="au-row-title" class:wrap dir="auto">
      {#if href}<a {href}>{title}</a>{:else}<button type="button" class="name" on:click={play}>{title}</button>{/if}
    </h3>
    {#if by}<p class="au-meta by" dir="auto">{by}</p>{/if}
    {#if shown.length}
      <p class="au-meta"><span class="facts">{#each shown as text}<span><bdi>{text}</bdi></span>{/each}</span></p>
    {/if}
  </div>
  <button type="button" class="au-round sm" class:ghost={!on} on:click={play} aria-label={on ? `Pause ${title}` : `Play ${title}`}>
    {#if on}
      <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.8" height="14" rx="1" /><rect x="13.7" y="5" width="3.8" height="14" rx="1" /></svg>
    {:else}
      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
    {/if}
  </button>
</li>

<style>
  .current {
    background: var(--ad-band);
  }

  .number {
    flex: 0 0 1.75rem;
    text-align: center;
    font-size: 0.9375rem;
    font-variant-numeric: tabular-nums;
    color: var(--ad-muted);
  }

  .name {
    max-width: 100%;
    overflow: hidden;
    font: inherit;
    color: inherit;
    text-align: inherit;
    text-overflow: ellipsis;
    white-space: inherit;
  }

  .name::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .au-meta {
    display: block;
    margin-bottom: 0;
    overflow: hidden;
  }

  .by {
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .by + .au-meta {
    margin-top: 0.125rem;
  }

  /* Every fact has a dot before it; the one at the start of a line falls outside. */
  .facts {
    display: flex;
    flex-wrap: wrap;
    margin-left: -1.125rem;
  }

  .facts > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .facts > span::before {
    content: '';
    display: inline-block;
    width: 0.1875rem;
    height: 0.1875rem;
    margin: 0 0.46875rem;
    border-radius: 50%;
    background: currentColor;
    vertical-align: middle;
  }
</style>
