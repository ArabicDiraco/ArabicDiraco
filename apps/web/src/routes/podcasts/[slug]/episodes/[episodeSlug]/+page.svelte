<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import LikeButton from '$components/social/LikeButton.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import CommentSection from '$components/social/CommentSection.svelte';
  import PlayerPanel from '$components/audio/PlayerPanel.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import { day, episodeCover, episodeHref, episodeTrack, howLong, shortDay, showAuthor, showHref } from '$lib/listen';

  export let data;

  $: episode = data.episode;
  $: podcast = data.podcast;
  $: author = episode.hosts || showAuthor(podcast);
  $: transcript = episode.transcript || episode.transcriptText;
  $: queue = [episode, ...data.more].map((e) => episodeTrack(e, podcast));

  let tab: 'notes' | 'transcript' = 'notes';

  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'PodcastEpisode',
    name: episode.title,
    description: episode.description,
    datePublished: episode.publishedAtUtc,
    ...(episode.durationSeconds && { timeRequired: `PT${Math.floor(episode.durationSeconds)}S` }),
    ...(episode.audioStreamUrl && { associatedMedia: { '@type': 'MediaObject', contentUrl: episode.audioStreamUrl } }),
    partOfSeries: { '@type': 'PodcastSeries', name: podcast.title, url: `${$page.data.siteOrigin}${showHref(podcast)}` }
  };
</script>

<SeoHead
  title="{episode.title} — {podcast.title}"
  description={episode.description || `An episode of ${podcast.title}.`}
  image={episode.coverImageUrl || podcast.coverImageUrl}
  type="article"
  publishedTime={episode.publishedAtUtc}
  {schema}
/>

<div class="au-page">
  <a href={showHref(podcast)} class="ad-back">Back to <bdi>{podcast.title}</bdi></a>

  <div class="player-wrap">
    <PlayerPanel
      track={queue[0]}
      {queue}
      image={episodeCover(episode, podcast)}
      kicker={[podcast.title, episode.episodeNumber ? `Episode ${episode.episodeNumber}` : ''].filter(Boolean).join(' · ')}
      byline={[author === podcast.title ? '' : author, day(episode.publishedAtUtc), howLong(episode.durationSeconds)].filter(Boolean).join(' · ')}
    >
      <svelte:fragment slot="actions">
        <LikeButton contentId={episode.id} contentType="PodcastEpisode" count={data.social.likeCount} isLiked={data.social.isLiked} />
        <SaveButton
          contentId={episode.id}
          contentType="PodcastEpisode"
          isSaved={data.social.isSaved}
          title={episode.title}
          slug="{podcast.slug}/episodes/{episode.slug || episode.id}"
          author={podcast.title}
        />
        <ShareButton title={episode.title} contentId={episode.id} contentType="PodcastEpisode" count={data.social.shareCount} />
      </svelte:fragment>
    </PlayerPanel>
  </div>

  <div class="ep-body" class:alone={!data.more.length}>
    <div class="ep-main">
      {#if transcript}
        <div class="ad-chips" role="tablist" aria-label="About this episode">
          <button type="button" role="tab" class="ad-chip" class:active={tab === 'notes'} aria-selected={tab === 'notes'} on:click={() => (tab = 'notes')}>Notes</button>
          <button type="button" role="tab" class="ad-chip" class:active={tab === 'transcript'} aria-selected={tab === 'transcript'} on:click={() => (tab = 'transcript')}>Transcript</button>
        </div>
      {:else}
        <h2 class="au-section-title">About this episode</h2>
      {/if}

      <div class="text" dir="auto">{tab === 'transcript' ? transcript : episode.description || 'The makers wrote nothing about this episode.'}</div>

      {#if podcast.outside}
        <p class="from">
          Made by {showAuthor(podcast)}. The sound comes straight from them.
          {#if episode.website || podcast.website}
            <a href={episode.website || podcast.website} target="_blank" rel="noopener">{episode.website ? 'This episode on their website' : 'Website of the show'}</a>
          {/if}
        </p>
      {:else}
        <CommentSection contentId={episode.id} contentType="PodcastEpisode" comments={data.comments} />
      {/if}
    </div>

    {#if data.more.length}
      <aside aria-labelledby="next-h">
        <div class="au-section-head">
          <h2 class="au-section-title" id="next-h">More episodes</h2>
          <a class="au-see-all" href={showHref(podcast)}>See all</a>
        </div>
        <ul class="au-list one">
          {#each data.more as e, i (e.id)}
            <PlayRow
              wrap
              title={e.title}
              href={episodeHref(e, podcast)}
              image={episodeCover(e, podcast)}
              details={[shortDay(e.publishedAtUtc), howLong(e.durationSeconds)]}
              track={queue[i + 1]}
              {queue}
            />
          {/each}
        </ul>
      </aside>
    {/if}
  </div>
</div>

<style>
  .player-wrap {
    margin-top: 1rem;
  }

  .ep-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 24rem);
    gap: 3rem;
    margin-top: 3rem;
  }

  .ep-body.alone {
    grid-template-columns: minmax(0, 44rem);
  }

  .text {
    margin: 1rem 0 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
    line-height: 1.75;
    color: var(--ad-text);
  }

  .from {
    margin: 2rem 0 0;
    padding-top: 1.25rem;
    border-top: 1px solid var(--ad-line);
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .from a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  @media (max-width: 900px) {
    .ep-body {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
      margin-top: 2rem;
    }
  }
</style>
