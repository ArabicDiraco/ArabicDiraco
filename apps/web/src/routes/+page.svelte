<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import BreakingTicker from '$components/news/BreakingTicker.svelte';
  import ArticleCard from '$components/news/ArticleCard.svelte';
  import MediaCard from '$components/media/MediaCard.svelte';
  import { playbackController } from '$lib/stores/player';

  export let data;

  $: heroArticle = data.featuredNews?.[0];
  $: subFeatured = data.featuredNews?.slice(1, 4) || [];
</script>

<SeoHead
  title="W1 — Global Media Platform"
  description="The home for global news, investigative journalism, immersive podcasts, high-fidelity audio, live radio, and digital books."
  schema={{
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': 'W1',
    'url': 'https://w1.com',
    'potentialAction': {
      '@type': 'SearchAction',
      'target': 'https://w1.com/search?q={search_term_string}',
      'query-input': 'required name=search_term_string'
    }
  }}
/>

<!-- Breaking News Banner -->
{#if data.breakingNews && data.breakingNews.length > 0}
  <BreakingTicker articles={data.breakingNews} />
{/if}

<div class="container home-layout">
  <!-- Hero Section -->
  {#if heroArticle}
    <section class="hero-section" aria-label="Featured Story">
      <div class="hero-grid">
        <!-- Main Lead Story -->
        <article class="hero-main">
          <a href="/news/{heroArticle.slug}" class="hero-media">
            {#if heroArticle.coverImageUrl}
              <img src={heroArticle.coverImageUrl} alt={heroArticle.title} class="hero-img" />
            {:else}
              <div class="hero-placeholder"></div>
            {/if}
            <span class="hero-badge">{heroArticle.category?.name || 'Top Story'}</span>
          </a>
          <div class="hero-content">
            <h1 class="hero-title">
              <a href="/news/{heroArticle.slug}">{heroArticle.title}</a>
            </h1>
            {#if heroArticle.summary}
              <p class="hero-summary">{heroArticle.summary}</p>
            {/if}
            <div class="hero-meta">
              {#if heroArticle.author}
                <span class="hero-author">By {heroArticle.author.displayName}</span>
              {/if}
              <time datetime={heroArticle.publishedAtUtc}>
                {new Date(heroArticle.publishedAtUtc).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </time>
              {#if heroArticle.readingTimeMinutes}
                <span>• {heroArticle.readingTimeMinutes} min read</span>
              {/if}
            </div>
          </div>
        </article>

        <!-- Sub-featured Stories -->
        {#if subFeatured.length > 0}
          <div class="hero-sub">
            <h2 class="sub-header">Featured Reporting</h2>
            <div class="sub-list">
              {#each subFeatured as item}
                <article class="sub-card">
                  <div class="sub-meta">
                    <span class="sub-category">{item.category?.name || 'News'}</span>
                    <time datetime={item.publishedAtUtc}>
                      {new Date(item.publishedAtUtc).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </time>
                  </div>
                  <h3 class="sub-title">
                    <a href="/news/{item.slug}">{item.title}</a>
                  </h3>
                  {#if item.summary}
                    <p class="sub-summary">{item.summary}</p>
                  {/if}
                </article>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </section>
  {/if}

  <!-- Live Radio Showcase -->
  {#if data.radioStations && data.radioStations.length > 0}
    <section class="home-section" aria-labelledby="radio-heading">
      <div class="section-header">
        <div>
          <h2 id="radio-heading" class="section-title">Live Radio Stations</h2>
          <p class="section-subtitle">Real-time global broadcasts streaming 24/7</p>
        </div>
        <a href="/radio" class="section-link">All Stations &rarr;</a>
      </div>

      <div class="radio-grid">
        {#each data.radioStations.slice(0, 4) as station}
          <div class="station-card">
            <div class="station-top">
              <div class="station-badge">
                <span class="pulse-dot"></span> LIVE
              </div>
              <span class="station-listeners">{station.listenerCount || 0} listening</span>
            </div>
            <div class="station-body">
              <h3 class="station-name"><a href="/radio/{station.slug}">{station.name}</a></h3>
              {#if station.genre}
                <span class="station-genre">{station.genre}</span>
              {/if}
              {#if station.currentProgram}
                <p class="station-program">{station.currentProgram}</p>
              {/if}
            </div>
            <button
              type="button"
              class="station-play-btn"
              on:click={() => playbackController.playTrack({
                id: station.id,
                title: station.name,
                creator: station.currentProgram || 'W1 Radio',
                artworkUrl: station.logoUrl,
                streamUrl: station.streamUrl,
                type: 'radio',
                durationSeconds: 0
              })}
              aria-label="Tune in to {station.name}"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Listen Live</span>
            </button>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  <!-- Home Feed Sections (Podcasts, Books, Audio) -->
  {#if data.homeFeed?.sections}
    {#each data.homeFeed.sections as section}
      <section class="home-section" aria-labelledby="section-{section.title.toLowerCase().replace(/\s+/g, '-')}">
        <div class="section-header">
          <div>
            <h2 id="section-{section.title.toLowerCase().replace(/\s+/g, '-')}" class="section-title">{section.title}</h2>
            {#if section.rankingMetadata}
              <p class="section-subtitle">{section.rankingMetadata}</p>
            {/if}
          </div>
          <a href="/{section.contentType.toLowerCase()}s" class="section-link">View All &rarr;</a>
        </div>

        <div class="media-grid">
          {#each section.items.slice(0, 6) as item}
            <MediaCard
              id={item.id}
              title={item.title}
              creator={item.creator?.displayName || item.creator?.username || 'W1 Creator'}
              artworkUrl={item.imageUrl}
              type={section.contentType.toLowerCase() === 'podcast' ? 'podcast' : section.contentType.toLowerCase() === 'book' ? 'book' : 'audio'}
              href="/{section.contentType.toLowerCase()}s/{item.id}"
            />
          {/each}
        </div>
      </section>
    {/each}
  {/if}

  <!-- Trending Section -->
  {#if data.trending && data.trending.length > 0}
    <section class="home-section" aria-labelledby="trending-heading">
      <div class="section-header">
        <div>
          <h2 id="trending-heading" class="section-title">Trending Across W1</h2>
          <p class="section-subtitle">What audiences around the world are consuming right now</p>
        </div>
        <a href="/discover" class="section-link">Explore Trends &rarr;</a>
      </div>

      <div class="trending-grid">
        {#each data.trending.slice(0, 6) as trend, idx}
          <div class="trending-item-card">
            <span class="trend-rank">0{idx + 1}</span>
            <div class="trend-info">
              <span class="trend-type">{trend.type}</span>
              <h3 class="trend-title">
                <a href="/{trend.type.toLowerCase()}s/{trend.id}">{trend.title}</a>
              </h3>
              {#if trend.creator}
                <p class="trend-creator">{trend.creator.displayName || trend.creator.username}</p>
              {/if}
              <div class="trend-stats">
                <span>{trend.playsOrViews.toLocaleString()} views</span>
                <span>• {trend.likes} likes</span>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .home-layout {
    padding-top: 1.5rem;
    padding-bottom: 4rem;
  }

  /* Hero Section */
  .hero-section {
    margin-bottom: 3.5rem;
  }

  .hero-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 2rem;
  }

  @media (min-width: 1024px) {
    .hero-grid {
      grid-template-columns: 2fr 1fr;
      gap: 2.5rem;
    }
  }

  .hero-main {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .hero-media {
    position: relative;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius-xl);
    overflow: hidden;
    background: var(--bg-secondary);
  }

  .hero-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.3s ease;
  }

  .hero-media:hover .hero-img {
    transform: scale(1.02);
  }

  .hero-placeholder {
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, var(--bg-tertiary), var(--bg-secondary));
  }

  .hero-badge {
    position: absolute;
    top: 1rem;
    left: 1rem;
    background: rgba(0, 0, 0, 0.75);
    color: #FFFFFF;
    backdrop-filter: blur(8px);
    padding: 0.3rem 0.75rem;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    border-radius: var(--radius-full);
  }

  .hero-title {
    font-size: 2.25rem;
    font-weight: 900;
    line-height: 1.15;
    letter-spacing: -0.03em;
    color: var(--text-primary);
  }

  .hero-title a:hover {
    color: var(--accent);
  }

  .hero-summary {
    font-size: 1.125rem;
    line-height: 1.6;
    color: var(--text-secondary);
  }

  .hero-meta {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.875rem;
    color: var(--text-muted);
  }

  .hero-author {
    font-weight: 600;
    color: var(--text-primary);
  }

  /* Sub Featured Column */
  .hero-sub {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .sub-header {
    font-size: 1.125rem;
    font-weight: 800;
    color: var(--text-primary);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding-bottom: 0.5rem;
    border-bottom: 2px solid var(--border-color);
  }

  .sub-list {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }

  .sub-card {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding-bottom: 1.25rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .sub-card:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .sub-meta {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .sub-category {
    font-weight: 700;
    color: var(--accent);
    text-transform: uppercase;
  }

  .sub-title {
    font-size: 1.125rem;
    font-weight: 700;
    line-height: 1.35;
    color: var(--text-primary);
  }

  .sub-title a:hover {
    color: var(--accent);
  }

  .sub-summary {
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--text-secondary);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* Section Styling */
  .home-section {
    margin-bottom: 4rem;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-bottom: 1.5rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--border-color);
  }

  .section-title {
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: var(--text-primary);
  }

  .section-subtitle {
    font-size: 0.875rem;
    color: var(--text-secondary);
    margin-top: 0.25rem;
  }

  .section-link {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--accent);
  }

  .section-link:hover {
    text-decoration: underline;
  }

  /* Radio Grid */
  .radio-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 1.25rem;
  }

  .station-card {
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
    padding: 1.25rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1rem;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .station-card:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
  }

  .station-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .station-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    background: var(--danger-subtle);
    color: var(--danger);
    font-weight: 700;
    font-size: 0.75rem;
    padding: 0.2rem 0.5rem;
    border-radius: var(--radius-full);
  }

  .pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--danger);
    animation: pulse 1.5s infinite;
  }

  @keyframes pulse {
    0% { transform: scale(0.95); opacity: 0.8; }
    50% { transform: scale(1.4); opacity: 1; }
    100% { transform: scale(0.95); opacity: 0.8; }
  }

  .station-listeners {
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .station-name {
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .station-genre {
    font-size: 0.75rem;
    color: var(--accent);
    font-weight: 600;
    text-transform: uppercase;
  }

  .station-program {
    font-size: 0.875rem;
    color: var(--text-secondary);
    margin-top: 0.25rem;
  }

  .station-play-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.6rem;
    border-radius: var(--radius-md);
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-weight: 600;
    font-size: 0.875rem;
    transition: all 0.15s ease;
  }

  .station-play-btn:hover {
    background: var(--accent);
    color: #FFFFFF;
  }

  /* Media Grid */
  .media-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 1.5rem;
  }

  /* Trending Grid */
  .trending-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 1.25rem;
  }

  .trending-item-card {
    display: flex;
    gap: 1.25rem;
    padding: 1rem;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
  }

  .trend-rank {
    font-size: 2rem;
    font-weight: 900;
    color: var(--text-muted);
    line-height: 1;
  }

  .trend-info {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .trend-type {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent);
    letter-spacing: 0.05em;
  }

  .trend-title {
    font-size: 0.9375rem;
    font-weight: 700;
    line-height: 1.35;
    color: var(--text-primary);
  }

  .trend-title a:hover {
    color: var(--accent);
  }

  .trend-creator {
    font-size: 0.8125rem;
    color: var(--text-secondary);
  }

  .trend-stats {
    font-size: 0.75rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }
</style>
