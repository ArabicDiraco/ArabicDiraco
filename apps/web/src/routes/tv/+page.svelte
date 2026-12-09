<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
</script>

<SeoHead
  title="Arabic Diraco TV & Video — Live and On-Demand"
  description="Watch live broadcasts, verified investigative reporting, documentaries, and video features on Arabic Diraco."
/>

<div class="ad-band">
  <div class="ad-band-inner">
    <img class="live-badge" src="/badges/live-tv.svg" alt="Live TV &amp; Video" width="216" height="40" />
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
  .live-badge {
    display: block;
    height: 2rem;
    width: auto;
    margin-bottom: 1rem;
  }

  .tv-page {
    padding-top: 1.5rem;
    padding-bottom: 3rem;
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
