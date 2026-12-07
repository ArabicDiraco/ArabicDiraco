<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
</script>

<SeoHead
  title="Arabic Diraco TV & Video — Live and On-Demand"
  description="Watch live broadcasts, verified investigative reporting, documentaries, and video features on Arabic Diraco."
/>

<div class="container tv-page">
  <header class="page-header">
    <div class="live-indicator">
      <span class="live-pulse"></span>
      <span class="live-label">LIVE TV & VIDEO</span>
    </div>
    <h1 class="page-title">Arabic Diraco Global TV</h1>
    <p class="page-subtitle">Stream verified reporting, investigative documentaries, and global live television.</p>
  </header>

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
    padding: 3rem 1.5rem 5rem;
    max-width: 1280px;
    margin: 0 auto;
  }

  .page-header {
    margin-bottom: 2.5rem;
  }

  .live-indicator {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: #FEF2F2;
    color: #DC2626;
    padding: 6px 14px;
    border-radius: 9999px;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.08em;
    margin-bottom: 1rem;
  }

  .live-pulse {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #DC2626;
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

  .page-title {
    font-size: 38px;
    font-weight: 800;
    color: #0c1f35;
    margin: 0 0 8px;
  }

  .page-subtitle {
    font-size: 16px;
    color: #64748b;
    margin: 0;
  }

  .tv-player-card {
    background: #0c1f35;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
  }

  .player-wrapper {
    aspect-ratio: 16 / 9;
    display: flex;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle at center, #173a63 0%, #0c1f35 100%);
    color: #ffffff;
    text-align: center;
  }

  .mock-play-icon {
    width: 72px;
    height: 72px;
    background: #ffffff;
    color: #173a63;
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

  .video-mock h2 {
    font-size: 24px;
    font-weight: 700;
    margin: 0 0 8px;
  }

  .video-mock p {
    font-size: 15px;
    color: #94a3b8;
    margin: 0;
  }
</style>
