<script lang="ts">
  export let kicker = 'Independent & global';
  export let title = 'Stories that matter, every single day';
  export let text =
    'News from reporters on the ground, plus everything you want to hear and read: podcasts, live radio, audio and books. All in one place, wherever you are.';
  export let ctaText = 'Start exploring';
  export let ctaHref = '/discover';
  export let image = '/images/conference.jpg';
  export let imageAlt = '';
  export let badge = 'Live radio, 24/7';
</script>

<section class="fb-wrap" aria-label={title}>
  <div class="frame">
    <!-- Background: rays on the dark top half, a wave into the bright bottom half -->
    <svg class="bg" viewBox="0 0 1200 420" preserveAspectRatio="none" aria-hidden="true">
      <g class="rays">
        {#each Array(9) as _, i}
          <polygon points="760,-60 {560 + i * 150},-200 {620 + i * 150},-200" transform="rotate({-60 + i * 15} 760 -60)" />
        {/each}
      </g>
      <path class="wave" d="M0 255 C 220 215, 420 210, 640 228 S 1000 268, 1200 190 L 1200 420 L 0 420 Z" />
    </svg>

    <div class="copy">
      <span class="kicker">{kicker}</span>
      <h2 class="title">{title}</h2>
      <div class="bottom">
        <a class="cta" href={ctaHref}>
          <span>{ctaText}</span>
          <span class="cta-dot" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
          </span>
        </a>
        <p class="text">{text}</p>
      </div>
    </div>

    <div class="photo-col">
      <div class="photo">
        <img src={image} alt={imageAlt} />
        {#if badge}<span class="badge">{badge}</span>{/if}
      </div>
      <span class="dash d1" aria-hidden="true"></span>
      <span class="dash d2" aria-hidden="true"></span>
      <span class="dash d3" aria-hidden="true"></span>
      <span class="dash d4" aria-hidden="true"></span>
    </div>
  </div>
</section>

<style>
  .fb-wrap {
    --fb-dark: var(--deep-navy, #0c1f35);
    --fb-mid: var(--navy, #173a63);
    --fb-bright: var(--gold, #f2b429);
    max-width: 1440px;
    margin: 0 auto;
    padding: clamp(16px, 2vw, 28px) clamp(12px, 1.5vw, 24px);
  }

  /* ---- The frame itself ---- */
  .frame {
    position: relative;
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 32px;
    min-height: 420px;
    padding: 44px 44px 36px 52px;
    border-radius: 32px;
    overflow: hidden;
    background: var(--fb-mid);
    isolation: isolate;
  }

  .bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: -1;
  }

  .rays polygon {
    fill: rgba(255, 255, 255, 0.05);
  }

  .wave {
    fill: var(--fb-bright);
  }

  /* ---- Left column ---- */
  .copy {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .kicker {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--fb-bright);
  }

  .title {
    margin: 0;
    max-width: 12em;
    font-family: 'Archivo', var(--font-sans);
    font-stretch: extra-condensed;
    font-weight: 800;
    font-size: clamp(40px, 5.4vw, 74px);
    line-height: 0.95;
    text-transform: uppercase;
    color: #fff;
    -webkit-text-stroke: 2px var(--fb-dark);
    paint-order: stroke fill;
    text-shadow: 4px 4px 0 var(--fb-bright);
  }

  .bottom {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 28px;
  }

  .cta {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    flex-shrink: 0;
    padding: 6px 6px 6px 22px;
    border: 2px solid var(--fb-dark);
    border-radius: 999px;
    background: #fff;
    color: var(--fb-dark);
    font-weight: 700;
    font-size: 15px;
    text-decoration: none;
    transition: transform 0.15s ease;
  }

  .cta:hover {
    transform: translateY(-2px);
  }

  .cta-dot {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--fb-dark);
    color: var(--fb-bright);
  }

  .cta-dot svg {
    width: 18px;
    height: 18px;
  }

  .text {
    margin: 0;
    max-width: 30em;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.5;
    color: var(--fb-dark);
  }

  /* ---- Right column: framed photo ---- */
  .photo-col {
    position: relative;
    display: flex;
    align-items: center;
  }

  .photo {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    border: 6px solid var(--fb-dark);
    border-radius: 24px;
    overflow: hidden;
    background: var(--fb-dark);
    box-shadow: 0 18px 40px rgba(12, 31, 53, 0.35);
  }

  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .badge {
    position: absolute;
    top: 16px;
    left: 16px;
    padding: 8px 14px;
    border: 2px solid var(--fb-dark);
    border-radius: 999px;
    background: #fff;
    color: var(--fb-dark);
    font-size: 13px;
    font-weight: 700;
  }

  /* little motion dashes around the photo */
  .dash {
    position: absolute;
    width: 18px;
    height: 4px;
    border-radius: 4px;
    background: #fff;
  }

  .d1 { top: 2%; right: -2%; transform: rotate(20deg); }
  .d2 { top: 10%; right: -4%; }
  .d3 { bottom: 26%; left: -6%; transform: rotate(35deg); background: var(--fb-dark); }
  .d4 { bottom: 14%; left: -5%; transform: rotate(-8deg); background: var(--fb-dark); }

  /* ---- Smaller screens: stack, photo on top ---- */
  @media (max-width: 860px) {
    .frame {
      grid-template-columns: 1fr;
      padding: 24px 20px 28px;
      border-radius: 24px;
      gap: 20px;
    }

    .photo-col {
      order: -1;
    }

    /* the wave would cut through the text here: the bottom block gets its own bright area instead */
    .wave {
      display: none;
    }

    .bottom {
      flex-direction: column-reverse;
      align-items: flex-start;
      gap: 16px;
      margin: 8px -20px -28px;
      padding: 34px 20px 28px;
      background: var(--fb-bright);
      border-radius: 50% 50% 0 0 / 28px 28px 0 0;
    }

    .title {
      -webkit-text-stroke-width: 1.5px;
      text-shadow: 3px 3px 0 var(--fb-bright);
    }

    .dash {
      display: none;
    }
  }
</style>
