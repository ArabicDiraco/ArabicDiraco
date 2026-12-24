<script lang="ts">
  import { page } from '$app/stores';
  import SeoHead from '$components/common/SeoHead.svelte';
  import FollowButton from '$components/social/FollowButton.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import { count, episodeCover, episodeHref, episodeTrack, howLong, shortDay, showAuthor, showCover, showHref } from '$lib/listen';
  import { playbackController, playerStore } from '$lib/stores/player';

  export let data;

  $: podcast = data.podcast;
  $: author = showAuthor(podcast);
  $: episodes = data.episodes;
  $: queue = episodes.map((e) => episodeTrack(e, podcast));
  $: newest = data.page === 1 ? queue[0] : undefined;
  $: current = !!newest && $playerStore.currentTrack?.id === newest.id;
  $: on = current && $playerStore.isPlaying;
  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'PodcastSeries',
    name: podcast.title,
    description: podcast.description,
    url: `${$page.data.siteOrigin}${showHref(podcast)}`,
    image: podcast.coverImageUrl,
    author: { '@type': podcast.outside ? 'Organization' : 'Person', name: author },
    ...(podcast.website && { sameAs: podcast.website })
  };

  function playNewest() {
    if (!newest) return;
    if (current) playbackController.togglePlay();
    else playbackController.playTrack(newest, queue);
  }
</script>

<SeoHead
  title="{podcast.title} — Arabic Diraco"
  description={podcast.description || `Listen to ${podcast.title} on Arabic Diraco.`}
  image={podcast.coverImageUrl}
  type="website"
  {schema}
/>

<div class="au-page">
  <a href="/podcasts" class="ad-back">Back to Podcasts</a>

  <header class="show">
    <div class="show-art"><CoverArt title={podcast.title} image={showCover(podcast)} size={480} /></div>
    <div class="show-info">
      {#if podcast.category}<p class="ad-kicker">{podcast.category}</p>{/if}
      <h1 class="show-title" dir="auto">{podcast.title}</h1>
      <p class="show-by" dir="auto">{author}{podcast.totalEpisodes ? ` · ${count(podcast.totalEpisodes, 'episode')}` : ''}</p>
    </div>
    <div class="show-more">
      {#if podcast.description && podcast.description !== author}<p class="show-desc" dir="auto">{podcast.description}</p>{/if}
      <div class="show-actions">
        {#if newest}
          <button type="button" class="ad-btn ad-btn--auto" on:click={playNewest}>{on ? 'Pause' : 'Play the newest episode'}</button>
        {/if}
        {#if podcast.creatorId}<FollowButton creatorId={podcast.creatorId} />{/if}
        <SaveButton contentId={podcast.id} contentType="Podcast" title={podcast.title} slug={podcast.slug} {author} />
        <ShareButton title={podcast.title} url="{$page.data.siteOrigin}{showHref(podcast)}" />
      </div>
    </div>
  </header>

  <section class="au-section" aria-labelledby="eps-h">
    <div class="au-section-head">
      <h2 class="au-section-title" id="eps-h">Episodes</h2>
      {#if podcast.website}<a class="au-see-all" href={podcast.website} target="_blank" rel="noopener">Website of the show</a>{/if}
    </div>

    {#if episodes.length}
      <ul class="au-list one">
        {#each episodes as e, i (e.id)}
          <PlayRow
            wrap
            title={e.title}
            href={episodeHref(e, podcast)}
            image={episodeCover(e, podcast)}
            details={[e.episodeNumber ? `Episode ${e.episodeNumber}` : '', shortDay(e.publishedAtUtc), howLong(e.durationSeconds)]}
            track={queue[i]}
            {queue}
          />
        {/each}
      </ul>

      {#if data.pages > 1}
        <nav class="pages" aria-label="More episodes">
          {#if data.page > 1}<a class="ad-btn ad-btn--outline ad-btn--auto" href="{showHref(podcast)}{data.page > 2 ? `?page=${data.page - 1}` : ''}">Newer</a>{/if}
          <span>Page {data.page} of {data.pages}</span>
          {#if data.page < data.pages}<a class="ad-btn ad-btn--outline ad-btn--auto" href="{showHref(podcast)}?page={data.page + 1}">Older</a>{/if}
        </nav>
      {/if}

      {#if podcast.outside}
        <p class="about">
          {podcast.title} is made by {author}, not by Arabic Diraco. The sound comes straight from them.
          {#if !podcast.totalEpisodes}These are the newest episodes{#if podcast.website}; older ones are on <a href={podcast.website} target="_blank" rel="noopener">the website of the show</a>{/if}.{/if}
        </p>
      {/if}
    {:else}
      <EmptyState sticker="podcast" title="No episodes yet" description="Save this show to find it back when the first one is out." actionLabel="All shows" actionHref="/podcasts" />
    {/if}
  </section>
</div>

<style>
  .show {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    gap: 1rem 2.5rem;
    margin-top: 1rem;
  }

  .show-art {
    grid-row: 1 / 3;
  }

  .show-info {
    align-self: end;
    min-width: 0;
  }

  .show-info .ad-kicker {
    margin: 0;
  }

  .show-title {
    margin: 0.375rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.5rem, 4vw, 2.75rem);
    font-weight: 800;
    line-height: 1.12;
    text-align: left;
    text-wrap: balance;
    overflow-wrap: anywhere;
    color: var(--ad-navy);
  }

  .show-by {
    margin: 0.5rem 0 0;
    text-align: left;
    color: var(--ad-muted);
  }

  .show-desc {
    max-width: 44rem;
    margin: 0 0 1.25rem;
    line-height: 1.6;
    white-space: pre-line;
    overflow-wrap: anywhere;
    color: var(--ad-text);
  }

  .show-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    margin-top: 2rem;
    color: var(--ad-muted);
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

  @media (max-width: 640px) {
    .show {
      grid-template-columns: 7.5rem minmax(0, 1fr);
      gap: 1.25rem;
    }

    .show-art {
      grid-row: auto;
    }

    .show-info {
      align-self: center;
    }

    .show-more {
      grid-column: 1 / -1;
    }
  }
</style>
