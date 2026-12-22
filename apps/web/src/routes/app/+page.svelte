<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import { allReal, screenUrl, type AppScreen } from '$lib/app-screens';

  export let data;

  // Same layout as the Online Banking page (/Banking).
  const features: { kicker: string; title: string; text: string; points: string[]; screen: AppScreen; reverse: boolean }[] = [
    {
      kicker: 'News',
      title: 'The day, in one list.',
      text: 'Our own stories and those of other newsrooms, newest first. Choose a section, or search for a subject.',
      points: ['World, business, technology and more', 'Save a story to read later', 'Every story names its source'],
      screen: 'news',
      reverse: false
    },
    {
      kicker: 'Markets',
      title: 'A page for every stock and coin.',
      text: 'Price, chart, key figures and news about the company. Stock prices are the last close; coins are updated through the day.',
      points: ['US stocks, index funds and the 50 largest coins', 'Charts from one month to a year', 'A watchlist that follows your account'],
      screen: 'stock',
      reverse: true
    },
    {
      kicker: 'Your account',
      title: 'Read without an account. Log in to keep things.',
      text: 'With your Diraco account, saved stories and your watchlist are the same in the app and on the website.',
      points: ['Radio and podcasts keep playing while you read', 'TV, books and HomeNet are one tap away', 'No ads'],
      screen: 'more',
      reverse: false
    }
  ];

  const row: { screen: AppScreen; title: string; text: string }[] = [
    { screen: 'story', title: 'Stories', text: 'Large type, light or dark, and nothing in the way.' },
    { screen: 'coin', title: 'Crypto', text: 'Price, chart and supply of each coin.' },
    { screen: 'stickers', title: 'Stickers', text: 'Send the Diraco pack to your friends.' },
    { screen: 'pay', title: 'Diraco Pay', text: 'What our payments app does, and the way to it.' }
  ];
</script>

<SeoHead title="iPhone app — Arabic Diraco" description="Arabic Diraco for iPhone: news, radio, podcasts, and a page for every stock and coin." />

<div class="page">
  <section class="hero">
    <div class="hero-text">
      <h1>Arabic Diraco on your iPhone.</h1>
      <p class="lead">News, radio, podcasts and the markets in one app.</p>
      <p class="lead" lang="ar" dir="rtl">الأخبار والراديو والبودكاست والأسواق في تطبيق واحد.</p>

      <div class="store-badges">
        {#if data.storeUrl}
          <a href={data.storeUrl} target="_blank" rel="noopener noreferrer" class="store-badge" dir="ltr" aria-label="Download on the App Store">
            <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
            </svg>
            <span class="store-text"><small>Download on the</small><strong>App Store</strong></span>
          </a>
        {:else}
          <span class="store-badge store-badge--soon" dir="ltr">
            <svg class="store-icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3Z" />
            </svg>
            <span class="store-text"><small>Coming soon to the</small><strong>App Store</strong></span>
          </span>
        {/if}
      </div>
      <p class="note">For iPhone with iOS 17 or later.{allReal ? '' : ' Design preview: the finished app may look a little different.'}</p>
    </div>

    <div class="hero-art">
      <div class="grid-lines" aria-hidden="true">
        <span class="gl gl-1"></span><span class="gl gl-2"></span><span class="gl gl-3"></span>
        <span class="gl gl-4"></span><span class="gl gl-5"></span><span class="gl gl-6"></span>
      </div>
      <div class="phone">
        <img class="frame" src={screenUrl('markets')} alt="Markets in the app: indexes, top gainers and top losers" width="780" height="1688" decoding="async" />
      </div>
    </div>
  </section>

  {#each features as f}
    <section class="feature" class:reverse={f.reverse}>
      <div class="feature-art">
        <div class="phone-small">
          <img class="frame" src={screenUrl(f.screen)} alt="{f.kicker} in the app" width="780" height="1688" loading="lazy" decoding="async" />
        </div>
      </div>
      <div class="feature-text">
        <span class="kicker">{f.kicker}</span>
        <h2>{f.title}</h2>
        <p>{f.text}</p>
        <ul class="checks">
          {#each f.points as point}
            <li>{point}</li>
          {/each}
        </ul>
      </div>
    </section>
  {/each}

  <section class="screens">
    <div class="screens-head">
      <h2>More in the app</h2>
    </div>
    <ul class="screen-grid">
      {#each row as item}
        <li>
          <div class="shot">
            <img class="frame" src={screenUrl(item.screen)} alt="{item.title} in the app" width="780" height="1688" loading="lazy" decoding="async" />
          </div>
          <h3>{item.title}</h3>
          <p>{item.text}</p>
        </li>
      {/each}
    </ul>
  </section>

  <section class="bottom">
    <h2>{data.storeUrl ? 'Get the app.' : 'Until the app is out'}</h2>
    <p>{data.storeUrl ? 'It is free, and you can read without an account.' : 'Everything on these screens is on the website too, on any phone.'}</p>
    <div class="bottom-actions">
      {#if data.storeUrl}
        <a href={data.storeUrl} target="_blank" rel="noopener noreferrer" class="ad-btn ad-btn--auto">Open the App Store</a>
      {:else}
        <a href="/news" class="ad-btn ad-btn--auto">Read the news</a>
      {/if}
      <a href="/markets" class="ad-btn ad-btn--outline ad-btn--auto">See the markets</a>
    </div>
  </section>
</div>

<style>
  .page {
    color: var(--ad-ink);
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    gap: 2rem;
    min-height: 32rem;
    padding: 0 var(--gutter);
    background: var(--ad-band);
    border-bottom: 1px solid var(--ad-line);
    overflow: hidden;
  }

  .hero h1 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(2.5rem, 4.6vw, 3.5rem);
    line-height: 1.04;
    letter-spacing: -0.035em;
    color: var(--ad-ink);
  }

  .lead {
    margin: 1.25rem 0 0;
    max-width: 26rem;
    color: var(--ad-text);
    line-height: 1.55;
  }

  .store-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 2rem;
  }

  .store-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.55rem 1.1rem;
    min-height: 3.25rem;
    border-radius: 10px;
    background: #0b0d10;
    color: #ffffff;
    border: 1px solid rgba(255, 255, 255, 0.14);
    text-decoration: none;
    transition: transform 140ms ease, background-color 140ms ease;
  }

  .store-badge:hover {
    background: #1b1f25;
    transform: translateY(-1px);
  }

  .store-icon {
    flex: none;
    display: block;
  }

  .store-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
    text-align: left;
  }

  .store-text small {
    font-size: 0.62rem;
    font-weight: 500;
    letter-spacing: 0.02em;
    opacity: 0.85;
  }

  .store-text strong {
    font-family: var(--ad-heading-font);
    font-size: 1.05rem;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin-top: 0.1rem;
  }

  .hero-art {
    position: relative;
    align-self: stretch;
    display: flex;
    justify-content: center;
    padding-top: 3.5rem;
  }

  .grid-lines {
    position: absolute;
    inset: 2.5rem -2rem 0;
  }

  .gl {
    position: absolute;
    border: 1px dashed #d9dade;
    border-radius: 2px;
  }

  .gl-1 { left: 0; top: 0; width: 34%; height: 34%; }
  .gl-2 { left: 14%; top: 18%; width: 30%; height: 40%; border-radius: 50%; }
  .gl-3 { right: 0; top: 6%; width: 28%; height: 30%; }
  .gl-4 { left: 4%; top: 52%; width: 40%; height: 30%; }
  .gl-5 { right: 6%; top: 44%; width: 26%; height: 40%; }
  .gl-6 { right: 18%; top: 22%; width: 22%; height: 22%; border-radius: 50%; }

  .phone {
    position: relative;
    width: 18.5rem;
    height: 30rem;
    overflow: hidden;
    margin-bottom: -1px;
  }

  /* The pictures are the bare screen; this is the phone around it. */
  .frame {
    display: block;
    width: 100%;
    height: auto;
    border: 0.4rem solid var(--ad-ink);
    border-radius: 2.4rem;
    background: #ffffff;
  }

  .shot .frame {
    border-width: 0.3rem;
    border-radius: 1.9rem;
  }

  .store-badge--soon {
    cursor: default;
  }

  .store-badge--soon:hover {
    background: #0b0d10;
    transform: none;
  }

  .note {
    margin: 1.25rem 0 0;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  /* Features */
  .feature {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3.5rem;
    align-items: center;
    padding: 4.25rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .feature.reverse .feature-art {
    order: 2;
  }

  .feature-art {
    display: flex;
    justify-content: center;
    height: 26rem;
    padding-top: 2.25rem;
    border-radius: var(--radius-xl, 18px);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line, var(--ad-line));
    overflow: hidden;
  }

  .phone-small {
    width: 16rem;
  }


  .kicker {
    display: inline-block;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-band);
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ad-muted);
  }

  .feature-text h2 {
    margin: 0.9rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.85rem, 3.2vw, 2.5rem);
    font-weight: 800;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  .feature-text p {
    margin: 1rem 0 0;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
    max-width: 30rem;
  }

  .checks {
    list-style: none;
    margin: 1.35rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .checks li {
    position: relative;
    padding-left: 1.45rem;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .checks li::before {
    content: '✓';
    position: absolute;
    left: 0;
    color: #16a34a;
    font-weight: 800;
  }

  /* 4-Screen Row */
  .screens {
    padding: 4rem var(--gutter);
    border-bottom: 1px dashed var(--ad-line);
  }

  .screens-head {
    max-width: 38rem;
    margin-bottom: 2rem;
  }

  .screens-head h2 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.75rem, 3vw, 2.35rem);
    font-weight: 800;
    letter-spacing: -0.025em;
  }

  .screen-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1.5rem 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .shot {
    height: 20.5rem;
    padding: 1.25rem 1.25rem 0;
    border-radius: var(--radius-lg, 14px);
    background: var(--ad-fill);
    border: 1px solid var(--ad-card-line, var(--ad-line));
    overflow: hidden;
  }

  .screen-grid h3 {
    margin: 0.95rem 0 0.25rem;
    font-size: 1rem;
  }

  .screen-grid p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  /* Bottom CTA */
  .bottom {
    padding: 4rem var(--gutter);
    text-align: center;
  }

  .bottom h2 {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.8rem, 3.2vw, 2.45rem);
    letter-spacing: -0.03em;
  }

  .bottom p {
    margin: 0.75rem auto 0;
    max-width: 36rem;
    color: var(--ad-muted);
  }

  .bottom-actions {
    margin-top: 1.75rem;
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  @media (max-width: 900px) {
    .hero,
    .feature {
      grid-template-columns: 1fr;
    }

    .hero {
      padding-top: 2.75rem;
    }

    .hero-art {
      padding-top: 1.5rem;
    }

    .phone {
      height: 24rem;
    }

    .feature.reverse .feature-art {
      order: 0;
    }

    .screen-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 640px) {
    .screen-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
