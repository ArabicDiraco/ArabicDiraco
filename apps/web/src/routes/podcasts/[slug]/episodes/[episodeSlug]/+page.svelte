<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import LikeButton from '$components/social/LikeButton.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import CommentSection from '$components/social/CommentSection.svelte';
  import { playbackController, playerStore } from '$lib/stores/player';

  export let data;

  $: episode = data.episode;
  $: podcast = data.podcast;
  $: isPlaying = $playerStore.isPlaying && $playerStore.currentTrack?.id === episode.id;

  let activeTab: 'notes' | 'transcript' = 'notes';

  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'PodcastEpisode',
    'name': episode.title,
    'description': episode.description,
    'datePublished': episode.publishedAtUtc,
    'timeRequired': `PT${Math.floor(episode.durationSeconds || 0)}S`,
    'partOfSeries': {
      '@type': 'PodcastSeries',
      'name': podcast.title,
      'url': `https://diraco.com/podcasts/${podcast.slug}`
    }
  };

  function formatDuration(seconds: number): string {
    if (!seconds) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function handlePlay() {
    if (isPlaying) {
      playbackController.togglePlay();
    } else {
      playbackController.playTrack({
        id: episode.id,
        title: episode.title,
        creator: podcast.title,
        artworkUrl: episode.coverImageUrl || podcast.coverImageUrl,
        streamUrl: episode.audioStreamUrl || `/api/v1/episodes/${episode.id}/audio`,
        type: 'podcast',
        durationSeconds: episode.durationSeconds || 0,
        episodeNumber: episode.episodeNumber,
        podcastSlug: podcast.slug
      });
    }
  }
</script>

<SeoHead
  title="{episode.title} — {podcast.title} | Arabic Diraco"
  description={episode.description || episode.title}
  image={episode.coverImageUrl || podcast.coverImageUrl}
  type="article"
  publishedTime={episode.publishedAtUtc}
  {schema}
/>

<div class="container episode-page">
  <!-- Breadcrumbs -->
  <nav class="breadcrumbs" aria-label="Breadcrumb">
    <a href="/">Home</a>
    <span class="sep">/</span>
    <a href="/podcasts">Podcasts</a>
    <span class="sep">/</span>
    <a href="/podcasts/{podcast.slug}">{podcast.title}</a>
  </nav>

  <!-- Hero Player Banner -->
  <header class="episode-hero">
    <div class="episode-art-box">
      <img
        src={episode.coverImageUrl || podcast.coverImageUrl || '/favicon.svg'}
        alt={episode.title}
        class="episode-art"
      />
    </div>

    <div class="hero-details">
      <div class="podcast-tag">
        <a href="/podcasts/{podcast.slug}">{podcast.title}</a>
        {#if episode.episodeNumber}
          <span>• Episode {episode.episodeNumber}</span>
        {/if}
      </div>

      <h1 class="episode-title">{episode.title}</h1>

      <div class="episode-stats">
        <time datetime={episode.publishedAtUtc}>
          {new Date(episode.publishedAtUtc).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
        </time>
        <span>•</span>
        <span>{formatDuration(episode.durationSeconds)} duration</span>
      </div>

      <div class="hero-action-row">
        <button
          type="button"
          class="hero-play-btn"
          on:click={handlePlay}
          aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
        >
          {#if isPlaying}
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
            <span>Pause Episode</span>
          {:else}
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>Play Episode</span>
          {/if}
        </button>

        <div class="social-actions">
          <LikeButton
            contentId={episode.id}
            contentType="PodcastEpisode"
            count={episode.likeCount || 0}
            isLiked={episode.isLiked || false}
          />
          <SaveButton
            contentId={episode.id}
            contentType="PodcastEpisode"
            isSaved={episode.isSaved || false}
          />
          <ShareButton
            title={episode.title}
            url="https://diraco.com/podcasts/{podcast.slug}/episodes/{episode.slug || episode.id}"
          />
        </div>
      </div>
    </div>
  </header>

  <!-- Navigation Tabs: Show Notes vs Transcript -->
  <div class="tabs-nav" role="tablist">
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'notes'}
      class="tab-btn"
      class:active={activeTab === 'notes'}
      on:click={() => (activeTab = 'notes')}
    >
      Episode Notes
    </button>
    {#if episode.transcript || episode.transcriptText}
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'transcript'}
        class="tab-btn"
        class:active={activeTab === 'transcript'}
        on:click={() => (activeTab = 'transcript')}
      >
        Transcript
      </button>
    {/if}
  </div>

  <!-- Tab Content -->
  <div class="tab-pane">
    {#if activeTab === 'notes'}
      <div class="notes-content">
        {#if episode.description}
          <p class="notes-text">{episode.description}</p>
        {:else}
          <p class="empty-text">No show notes provided for this episode.</p>
        {/if}
      </div>
    {:else}
      <div class="transcript-content">
        <p class="transcript-text">{episode.transcript || episode.transcriptText}</p>
      </div>
    {/if}
  </div>

  <!-- Comments -->
  <CommentSection
    contentId={episode.id}
    contentType="PodcastEpisode"
    comments={data.comments}
  />
</div>

<style>
  .episode-page {
    max-width: 860px;
    padding-top: 1.5rem;
    padding-bottom: 5rem;
  }

  .breadcrumbs {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8125rem;
    color: var(--text-muted);
    margin-bottom: 1.5rem;
  }

  .breadcrumbs a:hover {
    color: var(--accent);
  }

  .sep {
    color: var(--border-color);
  }

  .episode-hero {
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
    margin-bottom: 2.5rem;
    padding: 2rem;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
  }

  @media (min-width: 640px) {
    .episode-hero {
      flex-direction: row;
      align-items: center;
      gap: 2.25rem;
    }
  }

  .episode-art-box {
    width: 180px;
    height: 180px;
    flex-shrink: 0;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--bg-secondary);
  }

  .episode-art {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .hero-details {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    flex: 1;
  }

  .podcast-tag {
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--accent);
    display: flex;
    gap: 0.4rem;
  }

  .podcast-tag a:hover {
    text-decoration: underline;
  }

  .episode-title {
    font-size: 1.75rem;
    font-weight: 800;
    line-height: 1.25;
    color: var(--text-primary);
  }

  .episode-stats {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8125rem;
    color: var(--text-muted);
  }

  .hero-action-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
    margin-top: 0.75rem;
  }

  .hero-play-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.75rem 1.75rem;
    background: var(--accent);
    color: #FFFFFF;
    font-weight: 700;
    font-size: 1rem;
    border-radius: var(--radius-full);
    transition: transform 0.15s ease, background 0.15s ease;
  }

  .hero-play-btn:hover {
    transform: scale(1.02);
    background: var(--accent-hover);
  }

  .social-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  /* Tabs */
  .tabs-nav {
    display: flex;
    gap: 1.5rem;
    border-bottom: 2px solid var(--border-color);
    margin-bottom: 2rem;
  }

  .tab-btn {
    padding: 0.75rem 0.25rem;
    font-size: 1rem;
    font-weight: 700;
    color: var(--text-secondary);
    border-bottom: 2px solid transparent;
    margin-bottom: -2px;
    transition: all 0.15s ease;
  }

  .tab-btn:hover {
    color: var(--text-primary);
  }

  .tab-btn.active {
    color: var(--accent);
    border-bottom-color: var(--accent);
  }

  .tab-pane {
    margin-bottom: 4rem;
  }

  .notes-content, .transcript-content {
    font-size: 1.0625rem;
    line-height: 1.75;
    color: var(--text-primary);
  }

  .notes-text, .transcript-text {
    white-space: pre-line;
  }

  .empty-text {
    color: var(--text-muted);
    font-style: italic;
  }
</style>
