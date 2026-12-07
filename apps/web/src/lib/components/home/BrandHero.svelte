<script lang="ts">
  export let loggedIn = false;
  export let eyebrow = '';
  export let title = 'Your Gift Will Change and Improve Lives';
  export let description =
    'We are improving awareness of needs and creating opportunities for the future of Children in the Tropics.';
  export let ctaText = 'Donate Now';
  export let ctaHref = '/donate';
  export let videoText = 'WATCH THE VIDEO';
  export let videoHref = '#video';
  export let bgImage = '/images/hero-children-bg.jpg';

  let isVideoOpen = false;

  function openVideo(e: MouseEvent) {
    if (videoHref === '#video' || videoHref === '') {
      e.preventDefault();
      isVideoOpen = true;
    }
  }

  function closeVideo() {
    isVideoOpen = false;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && isVideoOpen) {
      closeVideo();
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<section
  class="hero"
  aria-label="Arabic Diraco introduction"
  style="--hero-bg-url: url('{bgImage}');"
>
  <div class="hero-overlay"></div>

  <div class="container hero-container">
    <div class="hero-copy">
      {#if eyebrow}
        <span class="eyebrow">{eyebrow}</span>
      {/if}
      <h1 class="hero-title">{title}</h1>
      <p class="hero-description">{description}</p>
      <div class="hero-actions">
        <a class="hero-cta" href={loggedIn ? (ctaHref === '/donate' ? '/donate' : '/news') : ctaHref}>
          {ctaText}
        </a>
      </div>
    </div>

    {#if videoText}
      <div class="hero-video-col">
        <a
          class="video-cta"
          href={videoHref}
          on:click={openVideo}
          aria-label={videoText}
        >
          <span class="play-btn" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="play-icon" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          <span class="video-label">{videoText}</span>
        </a>
      </div>
    {/if}
  </div>

  <!-- Decorative Wave Divider -->
  <div class="wave-container" aria-hidden="true">
    <svg
      class="hero-wave"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="heroWaveAccent" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#2a6659" stop-opacity="0.75" />
          <stop offset="40%" stop-color="#3b8c73" stop-opacity="0.7" />
          <stop offset="75%" stop-color="#5eb68d" stop-opacity="0.8" />
          <stop offset="100%" stop-color="#80cba3" stop-opacity="0.9" />
        </linearGradient>
      </defs>
      <!-- Accent ribbon -->
      <path
        d="M 0,48 C 220,10 440,22 720,54 C 980,84 1220,78 1440,16 L 1440,120 L 0,120 Z"
        fill="url(#heroWaveAccent)"
      />
      <!-- Foreground wave -->
      <path
        d="M 0,70 C 240,32 460,38 740,68 C 1000,98 1230,92 1440,34 L 1440,120 L 0,120 Z"
        fill="var(--bg-primary, #ffffff)"
      />
    </svg>
  </div>
</section>

<!-- Callouts under First Header (max 3, old style) -->
<section class="callouts" aria-label="Explore Arabic Diraco">
  <div class="container callout-grid">
    <a class="callout" href="/tv">TV <span aria-hidden="true">→</span></a>
    <a class="callout" href="/news">News <span aria-hidden="true">→</span></a>
    <a class="callout" href="/podcasts">Podcasts <span aria-hidden="true">→</span></a>
  </div>
</section>


{#if isVideoOpen}
  <div
    class="video-modal-backdrop"
    on:click={closeVideo}
    role="dialog"
    aria-modal="true"
    aria-label="Video presentation"
  >
    <div class="video-modal-content" on:click|stopPropagation>
      <button class="modal-close-btn" on:click={closeVideo} aria-label="Close video">
        <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
      <div class="video-wrapper">
        <div class="video-placeholder">
          <div class="video-icon-large">
            <svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
          <h3>Arabic Diraco Presentation</h3>
          <p>Improving awareness and creating opportunities for children in the tropics.</p>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .hero {
    position: relative;
    background-image: var(--hero-bg-url);
    background-size: cover;
    background-position: center 20%;
    background-repeat: no-repeat;
    color: #fff;
    min-height: 520px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    overflow: hidden;
  }

  .hero-overlay {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(95deg, rgba(10, 24, 42, 0.88) 0%, rgba(10, 24, 42, 0.72) 36%, rgba(10, 24, 42, 0.28) 68%, rgba(10, 24, 42, 0.12) 100%),
      linear-gradient(180deg, rgba(8, 20, 36, 0.45) 0%, transparent 40%);
    pointer-events: none;
    z-index: 1;
  }

  .hero-container {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding-top: 5rem;
    padding-bottom: 7.5rem;
    width: 100%;
    gap: 2rem;
  }

  .hero-copy {
    max-width: 580px;
  }

  .eyebrow {
    display: inline-block;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 1.4px;
    text-transform: uppercase;
    color: #80cba3;
    margin-bottom: 14px;
  }

  .hero-title {
    font-size: 46px;
    line-height: 1.12;
    font-weight: 800;
    margin: 0 0 18px;
    color: #ffffff;
    letter-spacing: -0.025em;
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
  }

  .hero-description {
    font-size: 17px;
    line-height: 1.55;
    color: rgba(255, 255, 255, 0.95);
    margin: 0 0 28px;
    max-width: 480px;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }

  .hero-actions {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .hero-cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
    color: #173a63;
    font-size: 16px;
    font-weight: 700;
    padding: 14px 34px;
    border-radius: 9999px;
    text-decoration: none;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .hero-cta:hover {
    background: #f4f7fa;
    transform: translateY(-2px);
    box-shadow: 0 6px 22px rgba(0, 0, 0, 0.3);
  }

  .hero-video-col {
    display: flex;
    align-items: center;
    padding-bottom: 0.5rem;
    flex-shrink: 0;
  }

  .video-cta {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    text-decoration: none;
    color: #ffffff;
    cursor: pointer;
    background: transparent;
    border: none;
    padding: 0;
    transition: opacity 0.2s ease;
  }

  .video-cta:hover .play-btn {
    transform: scale(1.08);
    box-shadow: 0 6px 22px rgba(0, 0, 0, 0.4);
  }

  .video-cta:hover .video-label {
    opacity: 0.9;
  }

  .play-btn {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: #ffffff;
    color: #173a63;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease;
    flex-shrink: 0;
  }

  .play-icon {
    width: 18px;
    height: 18px;
    margin-left: 2px;
  }

  .video-label {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #ffffff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
  }

  .wave-container {
    position: absolute;
    bottom: -1px;
    left: 0;
    width: 100%;
    height: 100px;
    pointer-events: none;
    z-index: 2;
  }

  .hero-wave {
    width: 100%;
    height: 100%;
    display: block;
  }

  /* Callouts under First Header */
  .callouts {
    padding: 32px 0 16px;
    background: var(--bg-primary, #ffffff);
  }

  .callout-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
  }

  .callout {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 1px solid var(--line, #d9dee3);
    border-radius: 6px;
    background: #fbfbfb;
    padding: 20px 22px;
    font-size: 17px;
    font-weight: 700;
    color: var(--link-blue, #0b5fae);
    text-decoration: none;
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
  }

  .callout:hover {
    background: #f4f6f7;
    border-color: #0b5fae;
    transform: translateY(-1px);
  }

  @media (max-width: 768px) {
    .callout-grid {
      grid-template-columns: 1fr;
    }
  }

  /* Video Modal */
  .video-modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.85);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    padding: 1.5rem;
  }

  .video-modal-content {
    position: relative;
    width: 100%;
    max-width: 800px;
    background: #0c1f35;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .modal-close-btn {
    position: absolute;
    top: 16px;
    right: 16px;
    background: rgba(255, 255, 255, 0.15);
    border: none;
    color: #fff;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 10;
    transition: background 0.2s ease;
  }

  .modal-close-btn:hover {
    background: rgba(255, 255, 255, 0.3);
  }

  .video-wrapper {
    aspect-ratio: 16 / 9;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #071422;
  }

  .video-placeholder {
    text-align: center;
    color: #fff;
    padding: 2rem;
  }

  .video-icon-large {
    width: 72px;
    height: 72px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 1rem;
    color: #80cba3;
  }

  .video-placeholder h3 {
    margin: 0 0 8px;
    font-size: 22px;
    font-weight: 700;
  }

  .video-placeholder p {
    margin: 0;
    color: #a0aec0;
    font-size: 15px;
    max-width: 450px;
  }

  @media (max-width: 1024px) {
    .hero-container {
      flex-direction: column;
      align-items: flex-start;
      gap: 2.5rem;
      padding-top: 4rem;
      padding-bottom: 6rem;
    }

    .hero-title {
      font-size: 36px;
    }

    .hero-video-col {
      padding-bottom: 0;
    }
  }

  @media (max-width: 640px) {
    .hero {
      min-height: 460px;
    }

    .hero-container {
      padding-top: 3rem;
      padding-bottom: 5.5rem;
      gap: 2rem;
    }

    .hero-title {
      font-size: 28px;
    }

    .hero-description {
      font-size: 15px;
      margin-bottom: 22px;
    }

    .hero-cta {
      padding: 12px 26px;
      font-size: 15px;
    }

    .wave-container {
      height: 70px;
    }
  }
</style>
