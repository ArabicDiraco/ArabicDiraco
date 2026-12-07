<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import { playbackController, playerStore } from '$lib/stores/player';
  import type { RadioStation } from '@arabicdiraco/sdk';

  export let data;

  function handleTuneIn(station: RadioStation) {
    playbackController.playTrack({
      id: station.id,
      title: station.name,
      creator: station.currentProgram || station.nowPlayingTrack || 'Arabic Diraco Radio',
      artworkUrl: station.logoUrl,
      streamUrl: station.streamUrl,
      type: 'radio',
      durationSeconds: 0
    });
  }
</script>

<SeoHead
  title="Live Radio Broadcasts — Arabic Diraco"
  description="Tune in to live 24/7 radio stations broadcasting global news, cultural analysis, ambient sound, and independent music."
/>

<div class="container radio-page">
  <header class="page-header">
    <div class="live-indicator">
      <span class="live-pulse"></span>
      <span class="live-label">LIVE BROADCASTS</span>
    </div>
    <h1 class="page-title">Arabic Diraco Global Radio</h1>
    <p class="page-subtitle">24/7 live audio streams curated by expert programmers and broadcast globally in real time.</p>
  </header>

  {#if data.stations && data.stations.length > 0}
    <div class="stations-grid">
      {#each data.stations as station}
        {@const isThisPlaying = $playerStore.isPlaying && $playerStore.currentTrack?.id === station.id}
        <article class="station-card" class:active-station={isThisPlaying}>
          <div class="station-header">
            <div class="station-logo-box">
              {#if station.logoUrl}
                <img src={station.logoUrl} alt={station.name} class="station-logo" />
              {:else}
                <div class="station-logo-fallback">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="2" />
                    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                  </svg>
                </div>
              {/if}
            </div>

            <div class="station-badges">
              <span class="badge-live">
                <span class="pulse-dot"></span> LIVE
              </span>
              {#if station.genre}
                <span class="badge-genre">{station.genre}</span>
              {/if}
            </div>
          </div>

          <div class="station-content">
            <h2 class="station-name">
              <a href="/radio/{station.slug}">{station.name}</a>
            </h2>

            {#if station.currentProgram}
              <div class="program-now">
                <span class="program-label">On Air:</span>
                <p class="program-title">{station.currentProgram}</p>
              </div>
            {/if}

            {#if station.nowPlayingTrack}
              <div class="track-now">
                <span class="track-label">Now Playing:</span>
                <p class="track-title">{station.nowPlayingTrack}</p>
              </div>
            {/if}

            {#if station.description}
              <p class="station-desc">{station.description}</p>
            {/if}
          </div>

          <div class="station-footer">
            <div class="listener-count">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span>{station.listenerCount || 0} listening</span>
            </div>

            <button
              type="button"
              class="tune-btn"
              class:playing={isThisPlaying}
              on:click={() => handleTuneIn(station)}
              aria-label={isThisPlaying ? 'Pause live radio' : `Tune in to ${station.name}`}
            >
              {#if isThisPlaying}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16"/>
                  <rect x="14" y="4" width="4" height="16"/>
                </svg>
                <span>Listening</span>
              {:else}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3"/>
                </svg>
                <span>Tune In</span>
              {/if}
            </button>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <EmptyState
      title="No Broadcasts Available"
      description="There are currently no active radio stations broadcasting on Arabic Diraco."
    />
  {/if}
</div>

<style>
  .radio-page {
    padding-top: 2rem;
    padding-bottom: 5rem;
  }

  .page-header {
    margin-bottom: 3rem;
    border-bottom: 1px solid var(--border-color);
    padding-bottom: 1.75rem;
  }

  .live-indicator {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }

  .live-pulse {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
    box-shadow: 0 0 8px var(--danger);
  }

  .live-label {
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: var(--danger);
  }

  .page-title {
    font-size: 2.5rem;
    font-weight: 900;
    letter-spacing: -0.03em;
    color: var(--text-primary);
  }

  .page-subtitle {
    font-size: 1.125rem;
    color: var(--text-secondary);
    margin-top: 0.5rem;
    max-width: 680px;
  }

  .stations-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 2rem;
  }

  .station-card {
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.5rem;
    transition: all 0.2s ease;
  }

  .station-card:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
    border-color: var(--border-focus);
  }

  .station-card.active-station {
    border-color: var(--accent);
    background: var(--accent-subtle);
  }

  .station-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .station-logo-box {
    width: 48px;
    height: 48px;
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--bg-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .station-logo {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .station-logo-fallback {
    color: var(--accent);
  }

  .station-badges {
    display: flex;
    gap: 0.4rem;
  }

  .badge-live {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.2rem 0.6rem;
    border-radius: var(--radius-full);
    background: var(--danger-subtle);
    color: var(--danger);
    font-size: 0.6875rem;
    font-weight: 800;
  }

  .pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--danger);
  }

  .badge-genre {
    padding: 0.2rem 0.6rem;
    border-radius: var(--radius-full);
    background: var(--bg-secondary);
    color: var(--text-secondary);
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
  }

  .station-content {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .station-name {
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .station-name a:hover {
    color: var(--accent);
  }

  .program-now, .track-now {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .program-label, .track-label {
    font-size: 0.6875rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--text-muted);
    letter-spacing: 0.04em;
  }

  .program-title, .track-title {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .station-desc {
    font-size: 0.875rem;
    color: var(--text-secondary);
    line-height: 1.5;
    margin-top: 0.25rem;
  }

  .station-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 1rem;
    border-top: 1px solid var(--border-subtle);
  }

  .listener-count {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .tune-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.45rem 1.15rem;
    border-radius: var(--radius-full);
    background: var(--text-primary);
    color: var(--bg-primary);
    font-weight: 700;
    font-size: 0.8125rem;
    transition: all 0.15s ease;
  }

  .tune-btn:hover {
    background: var(--accent);
    color: #FFFFFF;
  }

  .tune-btn.playing {
    background: var(--accent);
    color: #FFFFFF;
  }
</style>
