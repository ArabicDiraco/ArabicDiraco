<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import FollowButton from '$components/social/FollowButton.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import { playbackController, playerStore } from '$lib/stores/player';
  import type { PodcastEpisode } from '@arabicdiraco/sdk';

  export let data;

  $: podcast = data.podcast;
  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'PodcastSeries',
    'name': podcast.title,
    'description': podcast.description,
    'url': `https://diraco.com/podcasts/${podcast.slug}`,
    'image': podcast.coverImageUrl,
    'author': {
      '@type': 'Person',
      'name': podcast.authorName || podcast.creator?.displayName || 'Arabic Diraco Creator'
    }
  };

  function formatDuration(seconds: number): string {
    if (!seconds) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function formatDate(d: string): string {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function handlePlayEpisode(ep: PodcastEpisode) {
    const queue = data.episodes.map(e => ({
      id: e.id,
      title: e.title,
      creator: podcast.title,
      artworkUrl: e.coverImageUrl || podcast.coverImageUrl,
      streamUrl: e.audioStreamUrl || `/api/v1/episodes/${e.id}/audio`,
      type: 'podcast' as const,
      durationSeconds: e.durationSeconds || 0,
      episodeNumber: e.episodeNumber,
      podcastSlug: podcast.slug
    }));

    playbackController.playTrack({
      id: ep.id,
      title: ep.title,
      creator: podcast.title,
      artworkUrl: ep.coverImageUrl || podcast.coverImageUrl,
      streamUrl: ep.audioStreamUrl || `/api/v1/episodes/${ep.id}/audio`,
      type: 'podcast',
      durationSeconds: ep.durationSeconds || 0,
      episodeNumber: ep.episodeNumber,
      podcastSlug: podcast.slug
    }, queue);
  }
</script>

<SeoHead
  title="{podcast.title} — Arabic Diraco Podcasts"
  description={podcast.description || `Listen to ${podcast.title} on Arabic Diraco.`}
  image={podcast.coverImageUrl}
  type="website"
  {schema}
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <a href="/podcasts" class="ad-back">Back to Podcasts</a>
    <header class="show-header">
      <div class="show-cover-wrapper">
        {#if podcast.coverImageUrl}
          <img src={podcast.coverImageUrl} alt={podcast.title} class="show-cover-img" />
        {:else}
          <div class="show-cover-placeholder"></div>
        {/if}
      </div>

      <div class="show-info">
        {#if podcast.category}
          <span class="show-category">{podcast.category}</span>
        {/if}
        <h1 class="show-title">{podcast.title}</h1>
        <p class="show-host">Hosted by <strong>{podcast.authorName || podcast.creator?.displayName || 'Arabic Diraco Creator'}</strong></p>

        {#if podcast.description}
          <p class="show-description">{podcast.description}</p>
        {/if}

        <div class="show-actions">
          {#if podcast.creatorId}
            <FollowButton creatorId={podcast.creatorId} />
          {/if}
          {#if podcast.rssFeedUrl}
            <a href={podcast.rssFeedUrl} target="_blank" rel="noopener noreferrer" class="rss-link" aria-label="RSS Feed">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 11a9 9 0 0 1 9 9" />
                <path d="M4 4a16 16 0 0 1 16 16" />
                <circle cx="5" cy="19" r="1" />
              </svg>
              <span>RSS Feed</span>
            </a>
          {/if}
        </div>
      </div>
    </header>
  </div>
</div>

<div class="container podcast-show-page">
  <!-- Episodes List -->
  <section class="episodes-section" aria-labelledby="episodes-heading">
    <div class="episodes-header">
      <h2 id="episodes-heading" class="episodes-title">Episodes ({data.totalCount || data.episodes.length})</h2>
    </div>

    {#if data.episodes && data.episodes.length > 0}
      <div class="episodes-list">
        {#each data.episodes as ep}
          {@const isThisPlaying = $playerStore.isPlaying && $playerStore.currentTrack?.id === ep.id}
          <article class="episode-row" class:playing={isThisPlaying}>
            <button
              type="button"
              class="play-toggle-btn"
              on:click={() => handlePlayEpisode(ep)}
              aria-label={isThisPlaying ? `Pause ${ep.title}` : `Play ${ep.title}`}
            >
              {#if isThisPlaying}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              {:else}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              {/if}
            </button>

            <div class="episode-content">
              <div class="episode-meta">
                {#if ep.episodeNumber}
                  <span class="ep-num">Ep. {ep.episodeNumber}</span>
                {/if}
                <time datetime={ep.publishedAtUtc}>{formatDate(ep.publishedAtUtc)}</time>
                <span>• {formatDuration(ep.durationSeconds)}</span>
              </div>
              <h3 class="episode-title">
                <a href="/podcasts/{podcast.slug}/episodes/{ep.slug || ep.id}">{ep.title}</a>
              </h3>
              {#if ep.description}
                <p class="episode-desc">{ep.description}</p>
              {/if}
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <EmptyState
        title="No Episodes Released"
        description="This show has not published any episodes yet. Subscribe to be notified of new releases."
      />
    {/if}
  </section>
</div>

<style>
  .podcast-show-page {
    padding-top: 2rem;
    padding-bottom: 5rem;
  }

  .show-header {
    display: flex;
    flex-direction: column;
    gap: 2rem;
    margin-bottom: 3.5rem;
    padding-bottom: 2.5rem;
    border-bottom: 1px solid var(--border-color);
  }

  @media (min-width: 768px) {
    .show-header {
      flex-direction: row;
      align-items: flex-start;
      gap: 3rem;
    }
  }

  .show-cover-wrapper {
    width: 220px;
    height: 220px;
    flex-shrink: 0;
    border-radius: var(--radius-xl);
    overflow: hidden;
    box-shadow: var(--shadow-lg);
    background: var(--bg-secondary);
  }

  .show-cover-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .show-cover-placeholder {
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, var(--bg-secondary), var(--bg-tertiary));
  }

  .show-info {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .show-category {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent);
    letter-spacing: 0.05em;
  }

  .show-title {
    font-size: 2.25rem;
    font-weight: 900;
    color: var(--text-primary);
    line-height: 1.15;
    letter-spacing: -0.02em;
  }

  .show-host {
    font-size: 1rem;
    color: var(--text-secondary);
  }

  .show-description {
    font-size: 1rem;
    line-height: 1.6;
    color: var(--text-secondary);
    margin-top: 0.5rem;
    max-width: 720px;
  }

  .show-actions {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-top: 1rem;
  }

  .rss-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-secondary);
    padding: 0.45rem 1rem;
    border-radius: 4px;
    background: var(--bg-secondary);
    transition: all 0.15s ease;
  }

  .rss-link:hover {
    color: var(--text-primary);
    background: var(--bg-tertiary);
  }

  /* Episodes Section */
  .episodes-section {
    max-width: 900px;
  }

  .episodes-header {
    margin-bottom: 1.5rem;
  }

  .episodes-title {
    font-size: 1.5rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .episodes-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .episode-row {
    display: flex;
    align-items: flex-start;
    gap: 1.25rem;
    padding: 1.25rem;
    border-radius: var(--radius-lg);
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    transition: all 0.15s ease;
  }

  .episode-row:hover {
    border-color: var(--border-focus);
    background: var(--bg-secondary);
  }

  .episode-row.playing {
    border-color: var(--accent);
    background: var(--accent-subtle);
  }

  .play-toggle-btn {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--accent);
    color: #FFFFFF;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 0.25rem;
    transition: transform 0.15s ease;
  }

  .play-toggle-btn:hover {
    transform: scale(1.05);
  }

  .episode-content {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    flex: 1;
  }

  .episode-meta {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .ep-num {
    font-weight: 700;
    color: var(--accent);
  }

  .episode-title {
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.35;
  }

  .episode-title a:hover {
    color: var(--accent);
  }

  .episode-desc {
    font-size: 0.875rem;
    color: var(--text-secondary);
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
