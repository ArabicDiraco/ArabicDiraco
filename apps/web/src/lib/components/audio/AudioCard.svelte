<script lang="ts">
  import CoverArt from './CoverArt.svelte';
  import { recordingTone } from '$lib/covers';
  import { audioArtist, audioHref, coverTitle, howLong, type SiteAudio } from '$lib/listen';

  /** An audiobook, album or track on a shelf. */
  export let track: SiteAudio;
</script>

<a class="card" href={audioHref(track)}>
  <CoverArt title={coverTitle(track.title)} image={track.coverImageUrl} tone={recordingTone(track.title)} size={440} />
  <h3 dir="auto">{track.title}</h3>
  <p dir="auto">{audioArtist(track)}</p>
  {#if track.durationSeconds}<p>{howLong(track.durationSeconds)}</p>{/if}
</a>

<style>
  .card {
    min-width: 0;
    color: inherit;
    text-decoration: none;
  }

  h3 {
    display: -webkit-box;
    margin: 0.75rem 0 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.3;
    text-align: left;
    color: var(--ad-ink);
  }

  .card:hover h3 {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  p {
    margin: 0.1875rem 0 0;
    overflow: hidden;
    font-size: 0.875rem;
    line-height: 1.4;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ad-muted);
  }
</style>
