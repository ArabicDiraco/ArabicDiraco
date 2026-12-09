<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
</script>

<SeoHead
  title="Arabic Diraco TV & Video — Live and On-Demand"
  description="Watch live broadcasts, verified investigative reporting, documentaries, and video features on Arabic Diraco."
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <div class="live-indicator">
      <span class="live-pulse"></span>
      <span class="live-label">LIVE TV & VIDEO</span>
    </div>
    <h1 class="ad-title">Global TV</h1>
    <p class="ad-subtitle">Stream verified reporting, investigative documentaries, and global live television.</p>
  </div>
</div>

<div class="container tv-page">

  <div class="tv-player-card">
    <div class="player-wrapper">
      <div class="video-mock">
        <div class="mock-play-icon">
          <svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>
        <h2>Arabic Diraco Global Broadcast Network</h2>
        <p>Live satellite feed streaming worldwide in 1080p60.</p>
      </div>
    </div>
  </div>
</div>

<style>
  .tv-page {
    padding-top: 1.5rem;
    padding-bottom: 3rem;
  }

  .live-indicator {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--ad-error-bg);
    color: var(--ad-error);
    padding: 6px 14px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    margin-bottom: 1rem;
  }

  .live-pulse {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ad-error);
    box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7);
    animation: pulse 1.8s infinite;
  }

  @keyframes pulse {
    0% {
      transform: scale(0.95);
      box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7);
    }
    70% {
      transform: scale(1);
      box-shadow: 0 0 0 8px rgba(220, 38, 38, 0);
    }
    100% {
      transform: scale(0.95);
      box-shadow: 0 0 0 0 rgba(220, 38, 38, 0);
    }
  }

  .tv-player-card {
    background: var(--ad-navy);
    border-radius: 12px;
    overflow: hidden;
  }

  .player-wrapper {
    aspect-ratio: 16 / 9;
    padding: 1.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ad-navy);
    color: #ffffff;
    text-align: center;
  }

  .mock-play-icon {
    width: 72px;
    height: 72px;
    background: #ffffff;
    color: var(--ad-navy);
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 1.5rem;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
    cursor: pointer;
    transition: transform 0.2s ease;
  }

  .mock-play-icon:hover {
    transform: scale(1.08);
  }

  .video-mock {
    min-width: 0;
    max-width: 100%;
  }

  .video-mock h2 {
    color: #ffffff;
    font-size: 24px;
    font-weight: 600;
    margin: 0 0 8px;
  }

  .video-mock p {
    font-size: 15px;
    color: #c9d4df;
    margin: 0;
  }

  /* phones: the 16:9 box is short, so keep the play button and text inside it */
  @media (max-width: 600px) {
    .player-wrapper {
      aspect-ratio: auto;
      min-height: 15rem;
    }

    .mock-play-icon {
      width: 56px;
      height: 56px;
      margin-bottom: 1rem;
    }

    .video-mock h2 {
      font-size: 18px;
    }

    .video-mock p {
      font-size: 13px;
    }
  }
</style>
