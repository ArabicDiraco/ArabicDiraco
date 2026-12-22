<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  $: row1 = data.countries.filter((c) => c.rowGroup === 1);
  $: row2 = data.countries.filter((c) => c.rowGroup === 2);
  $: row3 = data.countries.filter((c) => c.rowGroup === 3);
</script>

<svelte:head>
  <title>{data.site?.defaultSeoTitle || 'Telebey | 5G Mobile & Home Internet'}</title>
  <meta
    name="description"
    content={data.site?.defaultSeoDescription ||
      'Pick a Telebey mobile plan with the monthly price on the card. Add home internet, extra SIMs, or a 5G phone.'}
  />
</svelte:head>

<!-- Hero Section (full-bleed background, inner content aligned to 1152px container) -->
<section class="hero">
  <div class="hero-bg">
    <video autoplay loop muted playsinline class="hero-video">
      <source src="/9805_Generation_Request.mp4" type="video/mp4" />
    </video>
    <div class="hero-scrim"></div>
  </div>

  <div class="hero-inner">
    <div class="hero-copy">
      <h1>
        5G mobile.<br />
        Home internet too.
      </h1>
      <p>
        Pick a Telebey mobile plan with the monthly price on the card. Add home internet, extra SIMs for the people
        you live with, or a phone from the shop. Keep your own phone and switch it on with an eSIM.
      </p>
      <div class="hero-actions">
        <a href="/plans" class="btn-white">See mobile plans</a>
        <a href="/homenet" class="btn-glass">Add home internet</a>
      </div>
    </div>

    <div class="hero-rule"></div>
    <div class="hero-meta">MOBILE PLANS · HOME INTERNET · PHONES</div>
  </div>
</section>

<!-- Features Bento Box (exact ISP_Web Home.tsx) -->
<section class="bento-sec">
  <div class="bento-wrap">
    <div class="bento-grid">
      <!-- Top Left: Global Coverage -->
      <article class="bento-card bento-wide bento-globe-card">
        <div class="bento-head">
          <div class="bento-copy">
            <h3>A monthly price<br />you can read</h3>
            <p>
              Every mobile plan shows the data and the price before you join. Move to a larger plan, pause it, or stop
              it when your needs change.
            </p>
          </div>
          <div class="bento-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M2 12h20" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
          </div>
        </div>
        <div class="globe-orb" aria-hidden="true">
          <div class="globe-inner"></div>
        </div>
      </article>

      <!-- Top Right: Mobile and home together -->
      <article class="bento-card bento-narrow">
        <div class="bento-head">
          <h3>Mobile and<br />home together</h3>
          <div class="bento-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M5 12.55a11 11 0 0 1 14.08 0" />
              <path d="M1.42 9a16 16 0 0 1 21.16 0" />
              <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
              <line x1="12" y1="20" x2="12.01" y2="20" />
            </svg>
          </div>
        </div>
        <p>
          Pair a mobile plan with home internet and keep both on one Telebey account. Add a SIM for someone else in the
          house when you need it.
        </p>
      </article>

      <!-- Bottom Left: Bring your own phone -->
      <article class="bento-card bento-narrow">
        <div class="bento-head">
          <h3>Bring your<br />own phone</h3>
          <div class="bento-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
              <path d="M12 18h.01" />
            </svg>
          </div>
        </div>
        <p>
          Keep the phone you already have. Turn on a Telebey eSIM in a few minutes, or pick a new 5G phone in the shop.
        </p>
      </article>

      <!-- Bottom Right: One line, or a whole household -->
      <article class="bento-card bento-wide bento-plan-card">
        <div class="bento-head">
          <h3>One line, or<br />a whole household</h3>
          <div class="bento-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect width="20" height="14" x="2" y="5" rx="2" />
              <line x1="2" x2="22" y1="10" y2="10" />
            </svg>
          </div>
        </div>
        <div class="plan-preview-wrap">
          <div class="plan-preview">
            <div class="plan-preview-top">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#1877f2" stroke="#1877f2" stroke-width="2" aria-hidden="true">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              <span class="plan-pill">LIGHT USE</span>
            </div>
            <h4>Starter · 5GB</h4>
            <p>Light 5G data for one person. Step up when you need more.</p>
            <div class="plan-price">
              <strong>$15</strong><span>/ month</span>
            </div>
          </div>
        </div>
      </article>
    </div>
  </div>
</section>

<!-- Built for the way you live (exact ISP_Web Home.tsx) -->
<section class="audience-sec">
  <div class="bento-wrap">
    <h2 class="sec-heading">Built for the way you live</h2>
    <div class="audience-grid">
      <article class="audience-card">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1877f2" stroke-width="2" aria-hidden="true">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <h3>Just you</h3>
        <p>A single mobile line with a data amount you can finish reading. Add a phone only if you want a new one.</p>
      </article>
      <article class="audience-card">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1877f2" stroke-width="2" aria-hidden="true">
          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
        <h3>Students</h3>
        <p>Start on the smaller plan, use campus Wi-Fi when you can, and move up for a semester when video and hotspot take over.</p>
      </article>
      <article class="audience-card">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1877f2" stroke-width="2" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <h3>Families</h3>
        <p>Home internet for the house, plus extra SIMs so everyone has their own line. One account, separate data.</p>
      </article>
    </div>
  </div>
</section>

<!-- Supported Countries Marquee (full-bleed, backed by live DB) -->
{#if data.countries.length > 0}
  <section class="marquee-sec" aria-label="Supported countries">
    {#if row1.length > 0}
      <div class="marquee-track">
        <div class="marquee-row">
          {#each [...row1, ...row1] as c}
            <div class="country-pill">
              <span class="flag" aria-hidden="true">{c.flag}</span>
              <span>{c.name}</span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
    {#if row2.length > 0}
      <div class="marquee-track">
        <div class="marquee-row marquee-row--rev">
          {#each [...row2, ...row2] as c}
            <div class="country-pill">
              <span class="flag" aria-hidden="true">{c.flag}</span>
              <span>{c.name}</span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
    {#if row3.length > 0}
      <div class="marquee-track">
        <div class="marquee-row marquee-row--soft">
          {#each [...row3, ...row3] as c}
            <div class="country-pill">
              <span class="flag" aria-hidden="true">{c.flag}</span>
              <span>{c.name}</span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .hero {
    position: relative;
    min-height: clamp(540px, 82vh, 760px);
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    overflow: hidden;
    padding: 6rem 0 2.25rem;
    color: #ffffff;
    background: #0d1624;
  }

  .hero-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
  }

  .hero-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scale(1.02);
  }

  .hero-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top,
      rgba(13, 22, 36, 0.84) 0%,
      rgba(13, 22, 36, 0.48) 52%,
      rgba(13, 22, 36, 0.22) 100%
    );
  }

  .hero-inner {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding-inline: var(--gutter);
  }

  .hero-copy {
    max-width: 56rem;
    margin-bottom: clamp(3.5rem, 8vw, 6rem);
  }

  .hero h1 {
    color: #ffffff;
    font-size: clamp(3rem, 7.5vw, 5.5rem);
    font-weight: 500;
    line-height: 1.05;
    letter-spacing: -0.03em;
    margin: 0;
  }

  .hero p {
    margin: 1.75rem 0 0;
    max-width: 42rem;
    font-size: clamp(1.1rem, 1.9vw, 1.25rem);
    font-weight: 300;
    line-height: 1.62;
    color: rgba(255, 255, 255, 0.92);
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.25rem;
    margin-top: 2rem;
  }

  .btn-white {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 3.5rem;
    padding: 0 2rem;
    border-radius: 999px;
    background: #ffffff;
    color: #000000;
    font-weight: 500;
    font-size: 1rem;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.18);
    transition: background 150ms ease;
  }

  .btn-white:hover {
    background: #e5e7eb;
  }

  .btn-glass {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 3.5rem;
    padding: 0 1.5rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.25);
    backdrop-filter: blur(8px);
    color: #ffffff;
    font-weight: 500;
    font-size: 1rem;
    transition: background 150ms ease;
  }

  .btn-glass:hover {
    background: rgba(255, 255, 255, 0.2);
  }

  .hero-rule {
    width: 100%;
    height: 1px;
    background: rgba(255, 255, 255, 0.2);
    margin-bottom: 1.5rem;
  }

  .hero-meta {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.15em;
    color: rgba(255, 255, 255, 0.9);
    text-transform: uppercase;
  }

  /* Bento Section */
  .bento-sec {
    padding: 6rem 0;
    background: #ffffff;
  }

  .bento-wrap {
    max-width: var(--container-max);
    margin: 0 auto;
    padding-inline: var(--gutter);
  }

  .bento-grid {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .bento-card {
    background: #f8fbff;
    border: 1px solid #e5f0ff;
    border-radius: 32px;
    padding: clamp(2rem, 3.5vw, 3rem);
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .bento-wide {
    grid-column: span 8;
  }

  .bento-narrow {
    grid-column: span 4;
  }

  .bento-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    position: relative;
    z-index: 2;
  }

  .bento-copy {
    max-width: 28rem;
  }

  .bento-card h3 {
    font-size: clamp(2rem, 3.2vw, 2.75rem);
    font-weight: 500;
    line-height: 1.1;
    letter-spacing: -0.025em;
    color: #111827;
  }

  .bento-card p {
    margin: 1.5rem 0 0;
    color: #64748b;
    font-size: 1.05rem;
    line-height: 1.65;
    position: relative;
    z-index: 2;
  }

  .bento-narrow .bento-head {
    margin-bottom: 4rem;
  }

  .bento-icon {
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    background: #1877f2;
    color: #ffffff;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    box-shadow: 0 20px 25px -5px rgba(24, 119, 242, 0.25);
    transition: transform 220ms ease;
  }

  .bento-card:hover .bento-icon {
    transform: scale(1.05);
  }

  .bento-globe-card {
    min-height: 23rem;
  }

  .globe-orb {
    position: absolute;
    right: -3rem;
    bottom: -6rem;
    width: 24rem;
    height: 24rem;
    border-radius: 50%;
    background: linear-gradient(to top right, #93c5fd, #e0f2fe, #ffffff);
    box-shadow: -30px -30px 60px rgba(255, 255, 255, 0.9) inset, 30px 30px 60px rgba(0, 0, 0, 0.05) inset;
    transition: transform 700ms ease-out;
  }

  .globe-inner {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    opacity: 0.2;
    background: radial-gradient(circle at 30% 30%, transparent 20%, rgba(24, 119, 242, 0.4) 80%);
  }

  .bento-globe-card:hover .globe-orb {
    transform: translate(-12px, -12px);
  }

  .bento-plan-card {
    min-height: 24rem;
  }

  .plan-preview-wrap {
    position: relative;
    margin-top: 2rem;
    min-height: 220px;
    width: 100%;
    display: flex;
    justify-content: flex-end;
  }

  .plan-preview {
    width: min(100%, 360px);
    background: #ffffff;
    border-radius: 24px;
    border: 1px solid rgba(239, 246, 255, 0.8);
    padding: 1.75rem;
    box-shadow: 0 20px 60px -15px rgba(24, 119, 242, 0.15);
    transform: rotate(-2deg);
    transition: transform 500ms ease-out;
  }

  .bento-plan-card:hover .plan-preview {
    transform: rotate(0deg);
  }

  .plan-preview-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1.75rem;
  }

  .plan-pill {
    background: #1877f2;
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    padding: 0.4rem 0.75rem;
    border-radius: 999px;
  }

  .plan-preview h4 {
    font-size: 1.5rem;
    font-weight: 700;
    color: #111827;
    margin: 0 0 0.75rem;
  }

  .plan-preview p {
    margin: 0 0 1.75rem;
    font-size: 0.875rem;
    color: #64748b;
    max-width: 85%;
  }

  .plan-price {
    display: flex;
    align-items: flex-end;
    gap: 0.35rem;
  }

  .plan-price strong {
    font-size: 3rem;
    font-weight: 900;
    line-height: 1;
    color: #111827;
  }

  .plan-price span {
    font-size: 0.875rem;
    color: #9ca3af;
    padding-bottom: 0.35rem;
    font-weight: 500;
  }

  /* Audience Section */
  .audience-sec {
    padding: 0 0 2rem;
    background: #ffffff;
  }

  .sec-heading {
    font-size: clamp(1.85rem, 3vw, 2.25rem);
    font-weight: 500;
    color: #111827;
    margin-bottom: 2.5rem;
  }

  .audience-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .audience-card {
    border-radius: 28px;
    border: 1px solid #e5f0ff;
    background: #f8fbff;
    padding: 2rem;
  }

  .audience-card h3 {
    font-size: 1.5rem;
    font-weight: 500;
    color: #111827;
    margin: 1.5rem 0 0.75rem;
  }

  .audience-card p {
    margin: 0;
    color: #64748b;
    line-height: 1.65;
  }

  /* Countries Marquee */
  .marquee-sec {
    padding: 3rem 0 4rem;
    background: #ffffff;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    mask-image: linear-gradient(to right, transparent, black 10%, black 90%, transparent);
    -webkit-mask-image: linear-gradient(to right, transparent, black 10%, black 90%, transparent);
  }

  .marquee-track {
    overflow: hidden;
    display: flex;
  }

  .marquee-row {
    display: flex;
    gap: 1.5rem;
    padding-left: 1.5rem;
    width: max-content;
    animation: tb-marquee 40s linear infinite;
  }

  .marquee-row--rev {
    animation: tb-marquee-rev 40s linear infinite;
    margin-left: 4rem;
  }

  .marquee-row--soft {
    opacity: 0.7;
  }

  .country-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.85rem 1.5rem;
    border-radius: 100px;
    background: #ffffff;
    border: 1px solid #f1f5f9;
    box-shadow: 0 4px 20px -8px rgba(0, 0, 0, 0.05);
    font-size: 15px;
    font-weight: 500;
    color: #4b5563;
    white-space: nowrap;
  }

  .flag {
    font-size: 1.4rem;
    line-height: 1;
  }

  @keyframes tb-marquee {
    0% {
      transform: translateX(0);
    }
    100% {
      transform: translateX(-50%);
    }
  }

  @keyframes tb-marquee-rev {
    0% {
      transform: translateX(-50%);
    }
    100% {
      transform: translateX(0);
    }
  }

  @media (max-width: 900px) {
    .bento-wide,
    .bento-narrow {
      grid-column: span 12;
    }

    .audience-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
