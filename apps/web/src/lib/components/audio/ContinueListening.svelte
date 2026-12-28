<script lang="ts">
  import { onMount } from 'svelte';
  import { preloadData } from '$app/navigation';
  import CoverArt from './CoverArt.svelte';
  import { audioTracks, howLong, type SiteAudio } from '$lib/listen';
  import { listeningNow, stopListening, type Listening } from '$lib/stores/listening';
  import { playbackController, playerStore, type PlayableTrack } from '$lib/stores/player';

  /** What someone began to hear in this browser and didn't finish. Nothing when there is nothing. Without a type: everything. */
  export let type: PlayableTrack['type'] | undefined = undefined;
  export let most = 6;

  let list: Listening[] = [];
  onMount(() => (list = listeningNow(type)));

  const playing = (l: Listening, id: string | undefined, on: boolean) => on && id === l.track.id;

  async function play({ track }: Listening) {
    if ($playerStore.currentTrack?.id === track.id) return playbackController.togglePlay();
    // At once, because a browser only starts sound right after a tap; the other chapters follow.
    playbackController.playTrack(track, [track]);
    if (!track.whole || !track.href) return;
    const page = await preloadData(track.href).catch(() => null);
    if (page?.type === 'loaded' && page.data.track) playbackController.setQueue(audioTracks(page.data.track as SiteAudio));
  }

  function remove(id: string) {
    stopListening(id);
    list = listeningNow(type);
  }
</script>

{#if list.length}
  <section class="going" aria-labelledby="going-h">
    <h2 class="au-section-title" id="going-h">Continue listening</h2>
    <ul>
      {#each list.slice(0, most) as l (l.track.id)}
        {@const on = playing(l, $playerStore.currentTrack?.id, $playerStore.isPlaying)}
        <li>
          <button type="button" class="au-round sm" on:click={() => play(l)} aria-label={on ? `Pause ${l.track.title}` : `Go on with ${l.track.title}`}>
            {#if on}
              <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.8" height="14" rx="1" /><rect x="13.7" y="5" width="3.8" height="14" rx="1" /></svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            {/if}
          </button>
          <span class="art"><CoverArt title={l.track.title} image={l.track.artworkUrl} tone={l.track.tone} showTitle={false} size={120} /></span>
          <a href={l.track.href ?? '#'}>
            <strong dir="auto">{l.track.title}</strong>
            <span dir="auto">{l.track.creator}</span>
            <span class="bar" aria-hidden="true"><span style="width: {Math.round((l.at / l.of) * 100)}%"></span></span>
            <span>{howLong(l.of - l.at)} left</span>
          </a>
          <button type="button" class="away" on:click={() => remove(l.track.id)} aria-label="Remove {l.track.title} from this list">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .going {
    margin-bottom: 2.5rem;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    gap: 1rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    min-width: 0;
    padding: 0.875rem;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  .art {
    flex: 0 0 3.25rem;
  }

  a {
    flex: 1;
    display: grid;
    gap: 0.125rem;
    min-width: 0;
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--ad-muted);
    text-decoration: none;
  }

  a > strong,
  a > span:not(.bar) {
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  a:hover strong {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .bar {
    height: 4px;
    margin: 0.25rem 0 0.125rem;
    overflow: hidden;
    border-radius: 999px;
    background: var(--ad-fill-hover);
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--ad-ink);
  }

  .away {
    flex: none;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    align-self: flex-start;
    border-radius: 50%;
    color: var(--ad-muted);
  }

  .away:hover {
    background: var(--ad-fill);
    color: var(--ad-ink);
  }

  .away svg {
    width: 1rem;
    height: 1rem;
  }
</style>
