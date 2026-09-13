<script lang="ts">
  export let loggedIn = false;
</script>

<section class="hero" aria-label="W1 introduction">
  <div class="container hero-grid">
    <div class="hero-copy">
      <span class="eyebrow">Global media</span>
      <h1>News, audio, and radio from around the world</h1>
      <p>Stream verified reporting, investigative podcasts, and live radio on W1.</p>
      <a class="hero-cta" href={loggedIn ? '/news' : '/login'}>
        {loggedIn ? 'Browse news' : 'Log in'}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </a>
    </div>
    <div class="hero-art" aria-hidden="true">
      <svg viewBox="0 0 700 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <rect width="700" height="500" fill="#0c1f35" />
        <rect x="0" y="0" width="175" height="167" fill="#f2b429" />
        <path d="M0 0 A175 167 0 0 1 175 167 L0 167 Z" fill="#1f6d4c" />
        <rect x="175" y="0" width="175" height="167" fill="#1f6d4c" />
        <circle cx="350" cy="0" r="110" fill="#f2b429" />
        <rect x="350" y="0" width="175" height="167" fill="#0c1f35" />
        <path d="M525 0 A87.5 83.5 0 0 1 612.5 83.5 A87.5 83.5 0 0 1 525 167 Z" fill="#cfe8e2" />
        <path d="M437.5 167 A87.5 83.5 0 0 1 525 83.5 L525 167 Z" fill="#173a63" />
        <rect x="525" y="0" width="175" height="167" fill="#cfe8e2" />
        <g stroke="#cfe8e2" stroke-width="6">
          <line x1="560" y1="10" x2="700" y2="10" />
          <line x1="560" y1="24" x2="700" y2="24" />
          <line x1="560" y1="38" x2="700" y2="38" />
          <line x1="560" y1="52" x2="700" y2="52" />
        </g>
        <rect x="0" y="167" width="175" height="166" fill="#cfe8e2" />
        <path d="M0 167 L175 167 L175 210 A85 85 0 0 1 0 210 Z" fill="#173a63" />
        <circle cx="70" cy="270" r="16" fill="#f2b429" />
        <rect x="175" y="167" width="175" height="166" fill="#1f6d4c" />
        <path d="M262.5 167 L350 167 L350 333 L262.5 333 A83 83 0 0 1 262.5 167 Z" fill="#0c1f35" />
        <path d="M290 200 L318 250 L262 250 Z" fill="#cfe8e2" />
        <rect x="350" y="167" width="175" height="166" fill="#173a63" />
        <rect x="400" y="217" width="66" height="66" fill="#cfe8e2" />
        <rect x="525" y="167" width="175" height="166" fill="#1f6d4c" />
        <circle cx="640" cy="250" r="55" fill="#f2b429" />
        <circle cx="640" cy="250" r="30" fill="#1f6d4c" />
        <rect x="0" y="333" width="175" height="167" fill="#173a63" />
        <circle cx="60" cy="420" r="75" fill="#0c1f35" />
        <circle cx="60" cy="420" r="14" fill="#f2b429" />
        <rect x="175" y="333" width="175" height="167" fill="#cfe8e2" />
        <path d="M215 500 L215 440 A45 45 0 0 1 305 440 L305 500 Z" fill="#173a63" />
        <rect x="350" y="333" width="175" height="167" fill="#1f6d4c" />
        <circle cx="400" cy="470" r="9" fill="#cfe8e2" />
        <circle cx="430" cy="470" r="9" fill="#cfe8e2" />
        <path d="M470 500 L520 420 L470 420 Z" fill="#cfe8e2" />
        <rect x="525" y="333" width="175" height="167" fill="#0c1f35" />
        <circle cx="600" cy="410" r="60" fill="#f2b429" />
        <path d="M600 410 A60 60 0 0 1 660 470 L600 470 Z" fill="#0c1f35" />
      </svg>
    </div>
  </div>
</section>

<section class="callouts" aria-label="Explore W1">
  <div class="container callout-grid">
    <a class="callout" href="/news">News <span aria-hidden="true">→</span></a>
    <a class="callout" href="/podcasts">Podcasts <span aria-hidden="true">→</span></a>
    <a class="callout" href="/radio">Radio <span aria-hidden="true">→</span></a>
    <a class="callout" href="/audio">Audio <span aria-hidden="true">→</span></a>
  </div>
</section>

<style>
  .hero {
    background: linear-gradient(135deg, #173a63 0%, #1d4a78 100%);
    color: #fff;
    overflow: hidden;
  }

  .hero-grid {
    display: grid;
    grid-template-columns: 1.05fr 1fr;
    align-items: stretch;
    gap: 2.5rem;
    min-height: 420px;
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 4rem 0;
    max-width: 520px;
  }

  .eyebrow {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 1.4px;
    text-transform: uppercase;
    opacity: 0.9;
    margin-bottom: 18px;
  }

  h1 {
    font-size: 48px;
    line-height: 1.08;
    font-weight: 800;
    margin: 0 0 22px;
    color: #fff;
    letter-spacing: -0.02em;
  }

  p {
    font-size: 17px;
    line-height: 1.55;
    color: #e7eef5;
    margin: 0 0 30px;
  }

  .hero-cta {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    align-self: flex-start;
    background: #fff;
    color: var(--ink);
    font-size: 16px;
    font-weight: 700;
    padding: 13px 20px;
    border-radius: 4px;
  }

  .hero-cta svg {
    width: 14px;
    height: 14px;
  }

  .hero-cta:hover {
    background: #f4f7fa;
  }

  .hero-art {
    display: flex;
    align-items: stretch;
    min-height: 260px;
  }

  .hero-art svg {
    width: 100%;
    height: 100%;
    display: block;
  }

  .callouts {
    padding: 56px 0 8px;
  }

  .callout-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
  }

  .callout {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #fbfbfb;
    padding: 20px 22px;
    font-size: 17px;
    font-weight: 700;
    color: var(--link-blue);
  }

  .callout:hover {
    background: #f4f6f7;
  }

  @media (max-width: 1024px) {
    .hero-grid {
      grid-template-columns: 1fr;
      min-height: 0;
      gap: 0;
    }

    .hero-copy {
      padding: 40px 0;
    }

    h1 {
      font-size: 34px;
    }

    .hero-art {
      min-height: 220px;
      margin: 0 -1.25rem;
    }

    .callout-grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  @media (max-width: 520px) {
    .callout-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
