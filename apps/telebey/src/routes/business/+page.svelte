<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;

  $: row1 = data.countries.filter((c) => c.rowGroup === 1);
  $: row2 = data.countries.filter((c) => c.rowGroup === 2);
</script>

<svelte:head>
  <title>Telebey Business | Mobile & Office Connectivity</title>
  <meta name="description" content="Telebey Business mobile data for sole traders, teams, and home offices on one invoice." />
</svelte:head>

<section class="biz-hero">
  <div class="biz-bg">
    <video autoplay loop muted playsinline class="biz-video">
      <source src="/2740_Generation_Successful.mp4" type="video/mp4" />
    </video>
    <div class="biz-scrim"></div>
  </div>

  <div class="biz-inner">
    <div class="biz-copy">
      <span class="biz-pill">Telebey Business</span>
      <h1>
        Lines for a team,<br />
        or just for you.
      </h1>
      <p>
        Telebey Business is mobile data for a one-person company or a whole team. One invoice, extra SIMs when you hire,
        and home-office internet when the work stays at the desk.
      </p>
      <div class="biz-actions">
        <a href="/find-store" class="btn-white">Contact sales</a>
        <a href="/plans" class="btn-glass">Enterprise solutions</a>
      </div>
    </div>

    <div class="biz-rule"></div>
    <div class="biz-meta">SOLE TRADERS · TEAMS · HOME OFFICES</div>
  </div>
</section>

<section class="biz-bento">
  <div class="biz-wrap">
    <div class="bento-grid">
      <article class="bento-card wide">
        <h3>Every line on<br />one invoice</h3>
        <p>
          See data use for each line, add a SIM when someone joins, and pause a line that is not in use. The monthly
          total stays on one bill.
        </p>
      </article>
      <article class="bento-card narrow">
        <h3>Made for<br />sole traders</h3>
        <p>A work line separate from your personal phone, with a plan you can raise or lower as client work changes.</p>
      </article>
      <article class="bento-card narrow">
        <h3>Help when the<br />line is the office</h3>
        <p>Reach Telebey support when a line, eSIM, or home-office connection is what keeps the work moving.</p>
      </article>
      <article class="bento-card wide">
        <h3>Grow the plan<br />as you grow</h3>
        <p>Start with one work SIM. Add lines and a home-office internet connection when the company gets bigger.</p>
      </article>
    </div>
  </div>
</section>

<section class="biz-marquee">
  <div class="biz-marquee-head">
    <span class="kicker">GLOBAL NETWORK AVAILABILITY</span>
    <p>Work lines that travel to {data.countries.length}+ supported destinations</p>
  </div>
  {#if row1.length > 0}
    <div class="marquee-track">
      <div class="marquee-row">
        {#each [...row1, ...row1] as c}
          <div class="country-pill"><span>{c.flag}</span><span>{c.name}</span></div>
        {/each}
      </div>
    </div>
  {/if}
  {#if row2.length > 0}
    <div class="marquee-track">
      <div class="marquee-row rev">
        {#each [...row2, ...row2] as c}
          <div class="country-pill"><span>{c.flag}</span><span>{c.name}</span></div>
        {/each}
      </div>
    </div>
  {/if}
</section>

<section class="biz-cta-sec">
  <div class="biz-wrap">
    <div class="biz-cta">
      <h2>A work line that<br />stays easy to run.</h2>
      <p>
        Tell us how many people need a SIM and whether the office is a home address. We will match a Telebey Business
        setup to that.
      </p>
      <a href="/find-store" class="btn-white">Request a Custom Quote</a>
    </div>
  </div>
</section>

<style>
  .biz-hero {
    position: relative;
    min-height: clamp(540px, 82vh, 740px);
    width: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    overflow: hidden;
    padding: 6rem 0 2.25rem;
    color: #ffffff;
    background: #0d1624;
  }

  .biz-bg {
    position: absolute;
    inset: 0;
  }

  .biz-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scale(1.02);
  }

  .biz-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0.2) 55%, transparent);
  }

  .biz-inner,
  .biz-wrap {
    max-width: var(--container-max);
    margin: 0 auto;
    padding-inline: var(--gutter);
    width: 100%;
  }

  .biz-inner {
    position: relative;
    z-index: 2;
  }

  .biz-copy {
    max-width: 56rem;
    margin-bottom: clamp(3.5rem, 8vw, 6rem);
  }

  .biz-pill {
    display: inline-flex;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(8px);
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 1.5rem;
  }

  .biz-hero h1 {
    color: #ffffff;
    font-size: clamp(3rem, 7vw, 5.5rem);
    font-weight: 500;
    line-height: 1.05;
  }

  .biz-hero p {
    margin: 1.5rem 0 0;
    max-width: 42rem;
    font-size: 1.2rem;
    font-weight: 300;
    line-height: 1.62;
    color: rgba(255, 255, 255, 0.92);
  }

  .biz-actions {
    display: flex;
    flex-wrap: wrap;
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
    color: #ffffff;
    font-weight: 500;
  }

  .biz-rule {
    height: 1px;
    background: rgba(255, 255, 255, 0.2);
    margin-bottom: 1.5rem;
  }

  .biz-meta {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.15em;
  }

  .biz-bento {
    padding: 6rem 0;
    background: #ffffff;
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
  }

  .wide {
    grid-column: span 8;
  }

  .narrow {
    grid-column: span 4;
  }

  .bento-card h3 {
    font-size: clamp(2rem, 3vw, 2.6rem);
    font-weight: 500;
    line-height: 1.1;
    color: #111827;
  }

  .bento-card p {
    margin: 1.5rem 0 0;
    color: #64748b;
    font-size: 1.05rem;
    line-height: 1.65;
  }

  .biz-marquee {
    padding: 2rem 0 5rem;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    mask-image: linear-gradient(to right, transparent, black 10%, black 90%, transparent);
    -webkit-mask-image: linear-gradient(to right, transparent, black 10%, black 90%, transparent);
  }

  .biz-marquee-head {
    text-align: center;
  }

  .kicker {
    display: block;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.2em;
    color: #1877f2;
    margin-bottom: 0.5rem;
  }

  .biz-marquee-head p {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 500;
    color: #111827;
  }

  .marquee-track {
    overflow: hidden;
  }

  .marquee-row {
    display: flex;
    gap: 1.5rem;
    width: max-content;
    animation: biz-scroll 40s linear infinite;
  }

  .marquee-row.rev {
    animation: biz-scroll-rev 40s linear infinite;
  }

  .country-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.85rem 1.5rem;
    border-radius: 100px;
    border: 1px solid #f1f5f9;
    background: #ffffff;
    font-size: 15px;
    color: #4b5563;
  }

  @keyframes biz-scroll {
    0% {
      transform: translateX(0);
    }
    100% {
      transform: translateX(-50%);
    }
  }

  @keyframes biz-scroll-rev {
    0% {
      transform: translateX(-50%);
    }
    100% {
      transform: translateX(0);
    }
  }

  .biz-cta-sec {
    padding: 3rem 0 6rem;
  }

  .biz-cta {
    background: #1877f2;
    color: #ffffff;
    border-radius: 3rem;
    padding: clamp(3rem, 6vw, 5rem);
    text-align: center;
  }

  .biz-cta h2 {
    color: #ffffff;
    font-size: clamp(2.2rem, 5vw, 3.75rem);
    font-weight: 500;
    line-height: 1.1;
    margin-bottom: 1.25rem;
  }

  .biz-cta p {
    max-width: 40rem;
    margin: 0 auto 2rem;
    color: rgba(255, 255, 255, 0.85);
    font-size: 1.2rem;
    font-weight: 300;
    line-height: 1.6;
  }

  @media (max-width: 900px) {
    .wide,
    .narrow {
      grid-column: span 12;
    }
  }
</style>
