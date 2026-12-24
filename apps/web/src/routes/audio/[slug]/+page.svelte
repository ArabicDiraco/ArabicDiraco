<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import LikeButton from '$components/social/LikeButton.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import CommentSection from '$components/social/CommentSection.svelte';
  import AudioCard from '$components/audio/AudioCard.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import { recordingTone } from '$lib/covers';
  import { audioArtist, audioHref, audioTracks, count, coverTitle, howLong } from '$lib/listen';
  import { listeningNow, type Listening } from '$lib/stores/listening';
  import { playbackController, playerStore } from '$lib/stores/player';

  export let data;

  $: track = data.track;
  $: artist = audioArtist(track);
  $: tracks = audioTracks(track);
  $: music = track.genre === 'Classical music';
  $: read = track.performer && track.performer !== artist ? `${music ? 'Played' : 'Read'} by ${track.performer}` : '';

  // Where someone was last time is only known in their own browser.
  let going: Listening[] = [];
  onMount(() => (going = listeningNow('audio')));
  $: place = going.find((l) => tracks.some((t) => t.id === l.track.id));

  $: current = tracks.find((t) => t.id === $playerStore.currentTrack?.id);
  $: on = !!current && $playerStore.isPlaying;

  function play() {
    if (current) return playbackController.togglePlay();
    playbackController.playTrack(tracks.find((t) => t.id === place?.track.id) ?? tracks[0], tracks);
  }

  $: schema = {
    '@context': 'https://schema.org',
    '@type': music ? 'MusicAlbum' : track.parts ? 'Audiobook' : 'AudioObject',
    name: track.title,
    description: track.description,
    url: `${$page.data.siteOrigin}${audioHref(track)}`,
    ...(music ? { byArtist: { '@type': 'Person', name: track.performer || artist } } : { author: { '@type': 'Person', name: artist } }),
    ...(!music && track.performer && { readBy: { '@type': 'Person', name: track.performer } }),
    ...(track.website && { isAccessibleForFree: true })
  };
</script>

<SeoHead
  title="{track.title} by {artist}: listen for free — Arabic Diraco"
  description={track.description || `Listen to ${track.title} by ${artist} on Arabic Diraco.`}
  image={track.coverImageUrl}
  type={music ? 'music.album' : 'website'}
  {schema}
/>

<div class="au-page">
  <a href="/audio" class="ad-back">All recordings</a>

  <header class="rec">
    <div class="rec-art"><CoverArt title={coverTitle(track.title)} image={track.coverImageUrl} tone={recordingTone(track.title)} size={480} /></div>
    <div class="rec-info">
      {#if track.genre}<p class="ad-kicker">{track.genre}</p>{/if}
      <h1 class="rec-title" dir="auto">{track.title}</h1>
      <p class="rec-by">{artist}</p>
    </div>
    <div class="rec-more">
      {#if track.description}<p class="rec-desc" dir="auto">{track.description}</p>{/if}
      <p class="rec-facts">
        {[read, track.parts ? count(track.parts.length, music ? 'piece' : 'part') : '', howLong(track.durationSeconds), track.playCount ? count(track.playCount, 'play') : ''].filter(Boolean).join(' · ')}
      </p>
      <div class="rec-actions">
        <button type="button" class="ad-btn ad-btn--auto" on:click={play}>{on ? 'Pause' : current || place ? 'Continue listening' : 'Start listening'}</button>
        {#each data.books as book}
          <a class="ad-btn ad-btn--outline ad-btn--auto" href="/books/{book.slug}">{data.books.length > 1 ? `Read ${book.title}` : 'Read the book'}</a>
        {/each}
      </div>
      {#if place && !current && track.parts}
        <p class="rec-place">You stopped in <bdi>{place.track.title}</bdi>, with {howLong(place.of - place.at)} to go.</p>
      {/if}
      <div class="rec-actions">
        <LikeButton contentId={track.id} contentType="AudioTrack" count={data.social.likeCount} isLiked={data.social.isLiked} />
        <SaveButton contentId={track.id} contentType="AudioTrack" isSaved={data.social.isSaved} title={track.title} slug={track.slug || track.id} author={artist} />
        <ShareButton title={track.title} contentId={track.id} contentType="AudioTrack" count={data.social.shareCount} />
      </div>
    </div>
  </header>

  {#if track.parts}
    <section class="au-section" aria-labelledby="parts-h">
      <h2 class="au-section-title" id="parts-h">{music ? 'The pieces' : 'Chapters'}</h2>
      <ul class="au-list parts">
        {#each tracks as t, i (t.id)}
          <PlayRow number={i + 1} title={t.title} details={[howLong(t.durationSeconds)]} track={t} queue={tracks} />
        {/each}
      </ul>
    </section>
  {/if}

  {#if track.website}
    <p class="about">
      {#if music}
        The players gave this recording to everyone.
      {:else}
        The copyright of this book has ended, and the volunteers of <a href="https://librivox.org" target="_blank" rel="noopener">LibriVox</a> gave this
        recording to everyone.
      {/if}
      The sound comes from the <a href={track.website} target="_blank" rel="noopener">Internet Archive</a>, where you can also download it.
    </p>
  {:else}
    <CommentSection contentId={track.id} contentType="AudioTrack" comments={data.comments} />
  {/if}

  {#if data.more.length}
    <section class="au-section" aria-labelledby="more-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="more-h">More to hear</h2>
        <a class="au-see-all" href="/audio">See all</a>
      </div>
      <div class="more">
        {#each data.more as t (t.id)}<AudioCard track={t} />{/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .rec {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    gap: 1rem 2.5rem;
    margin-top: 1rem;
  }

  .rec-art {
    grid-row: 1 / 3;
  }

  .rec-info {
    align-self: end;
    min-width: 0;
  }

  .rec-info .ad-kicker {
    margin: 0;
  }

  .rec-title {
    margin: 0.375rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.5rem, 4vw, 2.5rem);
    font-weight: 800;
    line-height: 1.15;
    text-align: left;
    text-wrap: balance;
    overflow-wrap: anywhere;
    color: var(--ad-navy);
  }

  .rec-by {
    margin: 0.5rem 0 0;
    color: var(--ad-muted);
  }

  .rec-desc {
    max-width: 44rem;
    margin: 0 0 0.75rem;
    line-height: 1.6;
    text-align: left;
    color: var(--ad-text);
  }

  .rec-facts,
  .rec-place {
    margin: 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .rec-place {
    margin-top: 0.75rem;
  }

  .rec-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin-top: 1.25rem;
  }

  .parts {
    row-gap: 0;
    margin-top: 0.75rem;
  }

  .about {
    max-width: 42rem;
    margin: 2.5rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .about a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  .more {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 2rem 1.5rem;
  }

  @media (max-width: 900px) {
    .more {
      display: flex;
      gap: 1rem;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0 var(--gutter) 0.5rem;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .more > :global(*) {
      flex: 0 0 9.5rem;
    }
  }

  @media (max-width: 640px) {
    .rec {
      grid-template-columns: 7.5rem minmax(0, 1fr);
      gap: 1.25rem;
    }

    .rec-art {
      grid-row: auto;
    }

    .rec-info {
      align-self: center;
    }

    .rec-more {
      grid-column: 1 / -1;
    }

    .rec-actions .ad-btn {
      flex: 1 1 auto;
    }
  }
</style>
