<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import { createRadioHub } from '$lib/services/signalr';
  import { playbackController, playerStore } from '$lib/stores/player';

  export let data;

  $: station = data.station;
  $: isPlaying = $playerStore.isPlaying && $playerStore.currentTrack?.id === station.id;

  // Reactive `station` is not set yet while the component starts, so read the initial values from data.
  let liveListeners = data.station.listenerCount || 0;
  let currentTrackTitle = data.station.nowPlayingTrack || 'Live Stream Broadcast';
  let currentArtist = '';
  let hubClient: ReturnType<typeof createRadioHub> = null;

  onMount(() => {
    hubClient = createRadioHub({
      onNowPlaying: (event) => {
        if (event.stationId === station.id) {
          currentTrackTitle = event.trackTitle;
          currentArtist = event.artistName || '';
        }
      },
      onListenerCount: (stationId, count) => {
        if (stationId === station.id) {
          liveListeners = count;
        }
      }
    });

    if (hubClient) {
      hubClient.joinStation(station.id);
    }
  });

  onDestroy(() => {
    if (hubClient) {
      hubClient.leaveStation(station.id);
      hubClient.disconnect();
    }
  });

  function handleTogglePlay() {
    if (isPlaying) {
      playbackController.togglePlay();
    } else {
      playbackController.playTrack({
        id: station.id,
        title: station.name,
        creator: currentArtist ? `${currentArtist} - ${currentTrackTitle}` : station.currentProgram || currentTrackTitle,
        artworkUrl: station.logoUrl,
        streamUrl: station.streamUrl,
        type: 'radio',
        durationSeconds: 0
      });
    }
  }
</script>

<SeoHead
  title="{station.name} — Live Arabic Diraco Radio"
  description="Listen live to {station.name}. {station.description || 'Broadcasting 24/7 in real-time audio.'}"
  image={station.logoUrl}
  type="website"
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <a href="/radio" class="ad-back">Back to Radio</a>
    <div class="broadcast-hero">
      <div class="broadcast-ambient-glow"></div>

      <div class="broadcast-main">
        <div class="station-meta-top">
          <div class="live-pill">
            <span class="pulse-indicator"></span>
            <span>ON AIR</span>
          </div>
          <div class="listeners-pill">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            <span>{liveListeners.toLocaleString()} Live Listeners</span>
          </div>
        </div>

        <div class="station-branding">
          <div class="station-avatar">
            {#if station.logoUrl}
              <img src={station.logoUrl} alt={station.name} class="avatar-img" />
            {:else}
              <div class="avatar-fallback">AD</div>
            {/if}
          </div>
          <div>
            <h1 class="station-name">{station.name}</h1>
            {#if station.genre}
              <span class="genre-tag">{station.genre}</span>
            {/if}
          </div>
        </div>

        <!-- Real-time Track Information via SignalR -->
        <div class="realtime-display">
          {#if station.currentProgram}
            <div class="program-block">
              <span class="display-label">Current Program</span>
              <p class="program-name">{station.currentProgram}</p>
            </div>
          {/if}

          <div class="now-playing-block">
            <span class="display-label">Now Playing</span>
            <p class="track-title">{currentTrackTitle}</p>
            {#if currentArtist}
              <p class="artist-name">{currentArtist}</p>
            {/if}
          </div>
        </div>

        <!-- Live Broadcast Controls -->
        <div class="broadcast-controls">
          <button
            type="button"
            class="stream-play-btn"
            class:is-active={isPlaying}
            on:click={handleTogglePlay}
            aria-label={isPlaying ? 'Pause broadcast' : 'Tune in to live broadcast'}
          >
            {#if isPlaying}
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
              <span>Stop Listening</span>
            {:else}
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Tune In Live</span>
            {/if}
          </button>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="container station-detail-page">
  {#if station.description}
    <section class="station-about">
      <h2 class="about-heading">About {station.name}</h2>
      <p class="about-text">{station.description}</p>
    </section>
  {/if}
</div>

<style>
  .station-detail-page {
    max-width: 860px;
    padding-top: 1.5rem;
    padding-bottom: 5rem;
  }

  .broadcast-hero {
    position: relative;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    padding: 2.5rem;
    overflow: hidden;
    margin-bottom: 3rem;
  }

  /* Mobile: the station box runs the full width of the screen, no grey at the sides */
  @media (max-width: 640px) {
    .broadcast-hero {
      margin: 0 -1.25rem -1.5rem;
      border-left: 0;
      border-right: 0;
      border-bottom: 0;
      border-radius: 0;
      padding: 1.75rem 1.25rem 2rem;
    }
  }

  .broadcast-ambient-glow {
    position: absolute;
    top: -50px;
    right: -50px;
    width: 250px;
    height: 250px;
    border-radius: 50%;
    background: var(--accent);
    opacity: 0.1;
    filter: blur(60px);
    pointer-events: none;
  }

  .broadcast-main {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }

  .station-meta-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .live-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0.85rem;
    border-radius: 4px;
    background: var(--danger-subtle);
    color: var(--danger);
    font-weight: 800;
    font-size: 0.75rem;
    letter-spacing: 0.05em;
  }

  .pulse-indicator {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
    animation: pulse 1.5s infinite;
  }

  @keyframes pulse {
    0% { transform: scale(0.95); opacity: 0.8; }
    50% { transform: scale(1.4); opacity: 1; }
    100% { transform: scale(0.95); opacity: 0.8; }
  }

  .listeners-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .station-branding {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .station-avatar {
    width: 72px;
    height: 72px;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--bg-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .avatar-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-fallback {
    font-size: 1.5rem;
    font-weight: 900;
    color: var(--accent);
  }

  .station-name {
    font-size: 2.25rem;
    font-weight: 900;
    letter-spacing: -0.03em;
    color: var(--text-primary);
  }

  .genre-tag {
    display: inline-block;
    font-size: 0.8125rem;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--accent);
    letter-spacing: 0.05em;
    margin-top: 0.25rem;
  }

  .realtime-display {
    background: var(--bg-secondary);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .display-label {
    font-size: 0.6875rem;
    font-weight: 800;
    text-transform: uppercase;
    color: var(--text-muted);
    letter-spacing: 0.05em;
    display: block;
    margin-bottom: 0.25rem;
  }

  .program-name {
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .track-title {
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .artist-name {
    font-size: 1rem;
    color: var(--text-secondary);
    margin-top: 0.15rem;
  }

  .broadcast-controls {
    display: flex;
    align-items: center;
  }

  .stream-play-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.85rem 2.25rem;
    border-radius: 4px;
    background: var(--accent);
    color: #FFFFFF;
    font-weight: 700;
    font-size: 1rem;
    transition: transform 0.15s ease, background 0.15s ease;
  }

  .stream-play-btn:hover {
    transform: scale(1.02);
    background: var(--accent-hover);
  }

  .stream-play-btn.is-active {
    background: var(--danger);
  }

  .station-about {
    margin-top: 2rem;
  }

  .about-heading {
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--text-primary);
    margin-bottom: 0.75rem;
  }

  .about-text {
    font-size: 1.0625rem;
    line-height: 1.7;
    color: var(--text-secondary);
  }
</style>
