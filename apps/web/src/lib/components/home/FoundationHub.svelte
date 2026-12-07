<script lang="ts">
  let selectedRegion = '';
  let activeSlide = 0; // 0: Investigations, 1: Briefings & Podcasts, 2: Global Radio

  const slides = [
    {
      subhead: 'FEATURED INVESTIGATIONS',
      title: 'Deep-dive reporting and investigative series uncovering stories that shape communities worldwide.',
      btnText: 'READ STORIES',
      btnHref: '/news',
      image: '/images/conference.jpg',
      tabLabel: 'Investigative News'
    },
    {
      subhead: 'AUDIO BRIEFINGS & PODCASTS',
      title: 'Listen to our latest briefings, original narrative series, and critical conversations with leading thinkers.',
      btnText: 'LISTEN NOW',
      btnHref: '/podcasts',
      image: '/images/mother-daughter.jpg',
      tabLabel: 'Latest Podcasts'
    },
    {
      subhead: 'GLOBAL RADIO & AUDIO',
      title: 'Continuous live broadcasts from independent studios and music producers streaming around the clock.',
      btnText: 'TUNE IN LIVE',
      btnHref: '/radio',
      image: '/images/hero-children-bg.jpg',
      tabLabel: 'Live Radio'
    }
  ];

  const regions = [
    'Global Edition',
    'North America',
    'Europe & United Kingdom',
    'Asia Pacific',
    'Latin America & Caribbean',
    'Middle East & North Africa',
    'Sub-Saharan Africa'
  ];

  function nextSlide() {
    activeSlide = (activeSlide + 1) % slides.length;
  }

  function prevSlide() {
    activeSlide = (activeSlide - 1 + slides.length) % slides.length;
  }

  function setSlide(index: number) {
    activeSlide = index;
  }

  function handleSearch(e: Event) {
    e.preventDefault();
    if (selectedRegion) {
      window.location.href = `/discover?region=${encodeURIComponent(selectedRegion)}`;
    } else {
      window.location.href = '/discover';
    }
  }
</script>

<div class="foundation-hub-wrapper">
  <!-- Top green border line -->
  <div class="top-stripe" aria-hidden="true"></div>

  <!-- SECTION 1: FIND WHAT YOU NEED -->
  <section class="section-find" aria-label="Find what you need">
    <div class="container grid-container">
      <!-- Blueprint grid decorative background lines -->
      <div class="grid-line grid-line-v1" aria-hidden="true"></div>
      <div class="grid-line grid-line-v2" aria-hidden="true"></div>
      <div class="grid-line grid-line-h1" aria-hidden="true"></div>

      <!-- Top Header Row -->
      <div class="find-head-row">
        <div class="emblem-col">
          <img src="/images/emblem.svg" alt="Foundation Emblem" class="emblem-img" width="56" height="64" />
          <div class="pattern-lines" aria-hidden="true">
            {#each Array(14) as _}
              <span class="p-line"></span>
            {/each}
          </div>
        </div>

        <div class="find-copy-col">
          <span class="find-eyebrow">Find What You Need</span>
          <h2 class="find-title">
            The stories defining our week, investigative podcasts, and live broadcasts from around the world.
          </h2>
        </div>

        <div class="arrow-col" aria-hidden="true">
          <svg class="curved-arrow" width="90" height="60" viewBox="0 0 90 60" fill="none">
            <path d="M5,15 C45,5 75,25 75,52" stroke="#6BCBB8" stroke-width="2" stroke-linecap="round" fill="none" />
            <polygon points="70,48 75,58 80,48" fill="#6BCBB8" />
          </svg>
        </div>
      </div>

      <!-- 6 Media Cards Grid (3x2) -->
      <div class="fancy-cards-grid">
        <!-- Card 1: News (Featured / Solid Teal) -->
        <article class="fancy-card card-support">
          <div class="card-icon-wrap">
            <svg class="card-svg invert-white" viewBox="0 0 24 24" width="40" height="40" stroke="currentColor" stroke-width="2" fill="none">
              <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
              <path d="M18 14h-8m8-4h-8m4-4h-4" />
            </svg>
          </div>
          <span class="card-kicker">News</span>
          <h3 class="card-title">The stories defining our week</h3>
          <p class="card-text">
            Stream verified reporting, investigative journalism, and breaking dispatches from correspondents around the globe.
          </p>
          <a href="/news" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>

        <!-- Card 2: Podcasts -->
        <article class="fancy-card card-resources">
          <div class="card-icon-wrap">
            <svg class="card-svg" viewBox="0 0 24 24" width="40" height="40" stroke="#007497" stroke-width="2" fill="none">
              <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
              <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
            </svg>
          </div>
          <span class="card-kicker">Podcasts</span>
          <h3 class="card-title">Listen to our latest briefings</h3>
          <p class="card-text">
            In-depth narrative audio, investigative multi-part series, and expert discussions on global politics, culture, and science.
          </p>
          <a href="/podcasts" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>

        <!-- Card 3: Trending -->
        <article class="fancy-card card-center">
          <div class="card-icon-wrap">
            <svg class="card-svg" viewBox="0 0 24 24" width="40" height="40" stroke="#007497" stroke-width="2" fill="none">
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
              <polyline points="17 6 23 6 23 12" />
            </svg>
          </div>
          <span class="card-kicker">Trending</span>
          <h3 class="card-title">What audiences are into now</h3>
          <p class="card-text">
            Explore the most read reports, shared perspectives, and active conversations resonating across the Arabic Diraco audience.
          </p>
          <a href="/discover" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>

        <!-- Card 4: Audio -->
        <article class="fancy-card card-center">
          <div class="card-icon-wrap">
            <svg class="card-svg" viewBox="0 0 24 24" width="40" height="40" stroke="#007497" stroke-width="2" fill="none">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </div>
          <span class="card-kicker">Audio</span>
          <h3 class="card-title">Audio to play next</h3>
          <p class="card-text">
            Seamless acoustic storytelling, high-fidelity music recordings, soundscapes, and curated listening journeys.
          </p>
          <a href="/audio" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>

        <!-- Card 5: Books -->
        <article class="fancy-card card-center">
          <div class="card-icon-wrap">
            <svg class="card-svg" viewBox="0 0 24 24" width="40" height="40" stroke="#007497" stroke-width="2" fill="none">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          </div>
          <span class="card-kicker">Books</span>
          <h3 class="card-title">Books worth your time</h3>
          <p class="card-text">
            Thoughtfully curated reading recommendations, literature reviews, and conversations with influential authors.
          </p>
          <a href="/books" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>

        <!-- Card 6: On air -->
        <article class="fancy-card card-center">
          <div class="card-icon-wrap">
            <svg class="card-svg" viewBox="0 0 24 24" width="40" height="40" stroke="#007497" stroke-width="2" fill="none">
              <circle cx="12" cy="12" r="2" />
              <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
            </svg>
          </div>
          <span class="card-kicker">On air</span>
          <h3 class="card-title">Live radio</h3>
          <p class="card-text">
            Real-time live station broadcasts, international news coverage, and curated sound 24 hours a day, 7 days a week.
          </p>
          <a href="/radio" class="card-link">
            View all <span class="arrow-sym">→</span>
          </a>
        </article>
      </div>

      <!-- Connect Locally / Regional Bureaus Row -->
      <div class="connect-locally-block">
        <div class="connect-icon-col">
          <img src="/images/connect-locally-icon.svg" alt="" class="connect-icon" />
        </div>
        <div class="connect-content-col">
          <h3 class="connect-title">Connect With Global Bureaus & Stations</h3>
          <p class="connect-text">
            Arabic Diraco reaches audiences worldwide through our network of international bureaus, independent correspondents, and partner stations operating across more than 32 countries.
          </p>
          <form class="connect-form" on:submit={handleSearch}>
            <div class="select-wrap">
              <select bind:value={selectedRegion} aria-label="Select your region" class="state-select">
                <option value="">SELECT A REGION</option>
                {#each regions as reg}
                  <option value={reg}>{reg}</option>
                {/each}
              </select>
              <span class="select-chevron" aria-hidden="true">⌄</span>
            </div>
            <button type="submit" class="search-btn">
              SEARCH <span aria-hidden="true">→</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  </section>

  <!-- SECTION 2: SPLIT FEATURE CAROUSEL BANNER -->
  <section class="section-feature-banner" aria-label="Featured programs">
    <div class="feature-banner-inner">
      <!-- Left side: Vibrant Teal Content -->
      <div class="feature-content-side">
        <div class="feature-text-block">
          <span class="feature-kicker">{slides[activeSlide].subhead}</span>
          <h2 class="feature-headline">{slides[activeSlide].title}</h2>
          <div class="feature-cta-row">
            <a href={slides[activeSlide].btnHref} class="feature-pill-btn">
              {slides[activeSlide].btnText}
            </a>
          </div>
        </div>

        <!-- Slider Arrows -->
        <div class="carousel-nav-arrows">
          <button class="nav-arrow prev" on:click={prevSlide} aria-label="Previous slide">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.5" fill="none">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button class="nav-arrow next" on:click={nextSlide} aria-label="Next slide">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.5" fill="none">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <!-- Bottom Tabs -->
        <div class="feature-tabs" role="tablist">
          {#each slides as item, idx}
            <button
              class="tab-btn"
              class:active={activeSlide === idx}
              role="tab"
              aria-selected={activeSlide === idx}
              on:click={() => setSlide(idx)}
            >
              {item.tabLabel}
            </button>
          {/each}
        </div>
      </div>

      <!-- Right side: Photo & Backdrop -->
      <div class="feature-media-side">
        <div class="media-container">
          <img
            src={slides[activeSlide].image}
            alt={slides[activeSlide].tabLabel}
            class="feature-img"
          />
        </div>
        <!-- Decorative mint background block & curve -->
        <div class="accent-mint-backdrop" aria-hidden="true"></div>
        <svg class="feature-circle-curve" viewBox="0 0 300 300" fill="none" aria-hidden="true">
          <circle cx="150" cy="150" r="140" stroke="#78DED4" stroke-width="1.5" />
        </svg>
      </div>
    </div>
  </section>

  <!-- SECTION 3: FEATURED NEWS -->
  <section class="section-featured-news" aria-label="Featured news">
    <div class="container news-container">
      <div class="news-header">
        <div class="news-icon-badge">
          <img src="/images/news-icon.svg" alt="" width="26" height="26" />
        </div>
        <div class="news-header-text">
          <span class="news-kicker">FEATURED STORIES</span>
          <h2 class="news-title">Read the latest reporting, analysis, and dispatches from Arabic Diraco journalists.</h2>
        </div>
        <div class="arrow-col" aria-hidden="true">
          <svg class="curved-arrow" width="90" height="60" viewBox="0 0 90 60" fill="none">
            <path d="M5,15 C45,5 75,25 75,52" stroke="#6BCBB8" stroke-width="2" stroke-linecap="round" fill="none" />
            <polygon points="70,48 75,58 80,48" fill="#6BCBB8" />
          </svg>
        </div>
      </div>

      <div class="news-grid-row">
        <!-- Left: Featured Story Card -->
        <div class="news-featured-card">
          <a href="/news" class="news-card-inner">
            <div class="news-img-wrap">
              <img src="/images/conference.jpg" alt="Global Journalism Summit" class="news-hero-img" />
            </div>
            <div class="news-lead-body">
              <span class="news-date">Today's Lead Story</span>
              <h3 class="news-article-title">Independent Journalism and the Future of Global Public Media</h3>
              <p class="news-snippet">
                Investigative reporters and international newsrooms come together to examine the critical stories defining our week.
              </p>
              <span class="read-more-link">READ MORE <span aria-hidden="true">→</span></span>
            </div>
          </a>
        </div>

        <!-- Right: Story List -->
        <div class="news-list-col">
          <article class="news-item-card">
            <span class="news-date">Investigative Podcast</span>
            <h3 class="news-article-title">
              <a href="/podcasts">The Evolution of Long-Form Audio in Digital Storytelling</a>
            </h3>
            <p class="news-snippet">
              How sound designers and journalists craft immersive narrative audio that captivates audiences and unpacks complex global issues.
            </p>
            <a href="/podcasts" class="read-more-link">
              READ MORE <span aria-hidden="true">→</span>
            </a>
          </article>

          <article class="news-item-card">
            <span class="news-date">Broadcast Briefing</span>
            <h3 class="news-article-title">
              <a href="/radio">Global Voices: Local Radio Stations Expanding International Reach</a>
            </h3>
            <p class="news-snippet">
              Independent community radio networks partner with Arabic Diraco to amplify local perspectives and verified reporting on an international stage.
            </p>
            <a href="/radio" class="read-more-link">
              READ MORE <span aria-hidden="true">→</span>
            </a>
          </article>
        </div>
      </div>
    </div>
  </section>
</div>

<style>
  .foundation-hub-wrapper {
    background: #ffffff;
    color: #173a63;
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
    overflow: hidden;
  }

  .top-stripe {
    height: 5px;
    background: #00A99D;
    width: 100%;
  }

  /* Grid lines overlay */
  .grid-container {
    position: relative;
    padding-top: 3.5rem;
    padding-bottom: 3.5rem;
  }

  .grid-line {
    position: absolute;
    pointer-events: none;
    z-index: 0;
  }

  .grid-line-v1 {
    top: 0;
    bottom: 0;
    left: calc(33.333% + 15px);
    width: 1px;
    background: #e4f2ee;
  }

  .grid-line-v2 {
    top: 0;
    bottom: 0;
    left: calc(66.666% + 15px);
    width: 1px;
    background: #e4f2ee;
  }

  /* Section 1: Find What You Need */
  .find-head-row {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: 80px 1fr 100px;
    gap: 2rem;
    align-items: flex-start;
    margin-bottom: 2.5rem;
  }

  .emblem-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5rem;
  }

  .emblem-img {
    width: 56px;
    height: 64px;
    object-fit: contain;
  }

  .pattern-lines {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    opacity: 0.55;
  }

  .p-line {
    display: block;
    height: 2px;
    background: #78DED4;
    width: 100%;
    border-radius: 1px;
  }

  .find-copy-col {
    padding-top: 0.5rem;
  }

  .find-eyebrow {
    display: block;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #007497;
    margin-bottom: 12px;
  }

  .find-title {
    font-size: 26px;
    line-height: 1.35;
    font-weight: 700;
    color: #007497;
    margin: 0;
    max-width: 680px;
  }

  .arrow-col {
    display: flex;
    justify-content: flex-end;
    padding-top: 2rem;
  }

  .curved-arrow {
    display: block;
  }

  /* Fancy Cards Grid */
  .fancy-cards-grid {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    border: 1px solid #d8ede7;
    background: #ffffff;
    box-shadow: 0 4px 20px rgba(0, 116, 151, 0.04);
  }

  .fancy-card {
    display: flex;
    flex-direction: column;
    padding: 2.25rem 2rem;
    border-right: 1px solid #d8ede7;
    border-bottom: 1px solid #d8ede7;
    transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
  }

  .fancy-card:nth-child(3n) {
    border-right: none;
  }

  .fancy-card:nth-last-child(-n+3) {
    border-bottom: none;
  }

  .fancy-card:hover {
    background-color: #f7fcfa;
  }

  /* Support Card (Filled Teal) */
  .card-support {
    background: #007497;
    color: #ffffff;
  }

  .card-support:hover {
    background-color: #006584;
  }

  .card-support .card-kicker {
    color: #78DED4;
  }

  .card-support .card-title {
    color: #ffffff;
  }

  .card-support .card-text {
    color: rgba(255, 255, 255, 0.92);
  }

  .card-support .card-link {
    color: #ffffff;
  }

  .card-kicker {
    display: block;
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: #00A99D;
    margin-bottom: 8px;
  }

  /* Other Cards */
  .card-resources,
  .card-center {
    background: #ffffff;
    color: #173a63;
  }

  .card-icon-wrap {
    margin-bottom: 1.5rem;
    height: 54px;
    display: flex;
    align-items: center;
  }

  .card-icon {
    width: 48px;
    height: 48px;
    object-fit: contain;
  }

  .invert-white {
    filter: brightness(0) invert(1);
  }

  .card-title {
    font-size: 21px;
    font-weight: 700;
    color: #007497;
    margin: 0 0 1rem;
  }

  .card-text {
    font-size: 14.5px;
    line-height: 1.6;
    color: #4a5568;
    margin: 0 0 2rem;
    flex-grow: 1;
  }

  .card-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #007497;
    text-decoration: none;
    transition: transform 0.2s ease;
  }

  .fancy-card:hover .card-link {
    transform: translateX(4px);
  }

  .arrow-sym {
    font-size: 15px;
    transition: transform 0.2s ease;
  }

  /* Connect Locally Block */
  .connect-locally-block {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: flex-start;
    gap: 2rem;
    padding: 3rem 2rem 1.5rem;
    margin-top: 1rem;
    border-bottom: 1px solid #e4f2ee;
  }

  .connect-icon-col {
    flex-shrink: 0;
  }

  .connect-icon {
    width: 56px;
    height: 56px;
    object-fit: contain;
  }

  .connect-content-col {
    flex-grow: 1;
  }

  .connect-title {
    font-size: 21px;
    font-weight: 700;
    color: #007497;
    margin: 0 0 0.5rem;
  }

  .connect-text {
    font-size: 15px;
    line-height: 1.6;
    color: #4a5568;
    margin: 0 0 1.25rem;
    max-width: 820px;
  }

  .connect-form {
    display: flex;
    align-items: center;
    gap: 1.5rem;
  }

  .select-wrap {
    position: relative;
    display: inline-block;
  }

  .state-select {
    appearance: none;
    background: #D3F4F1;
    color: #007497;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.05em;
    padding: 10px 36px 10px 16px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }

  .select-chevron {
    position: absolute;
    right: 12px;
    top: 50%;
    transform: translateY(-55%);
    color: #007497;
    pointer-events: none;
    font-size: 14px;
    font-weight: 800;
  }

  .search-btn {
    background: transparent;
    border: none;
    color: #007497;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
  }

  .search-btn:hover {
    text-decoration: underline;
  }

  /* SECTION 2: Split Feature Banner */
  .section-feature-banner {
    background: #ffffff;
    padding: 2.5rem 0 3.5rem;
  }

  .feature-banner-inner {
    max-width: 1280px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: 1.05fr 1fr;
    min-height: 480px;
    position: relative;
  }

  .feature-content-side {
    background: #00A99D;
    color: #ffffff;
    padding: 4rem 3.5rem 2rem;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    z-index: 2;
  }

  .feature-kicker {
    display: block;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #D3F4F1;
    margin-bottom: 1.25rem;
  }

  .feature-headline {
    font-size: 30px;
    line-height: 1.25;
    font-weight: 700;
    color: #ffffff;
    margin: 0 0 2rem;
    max-width: 480px;
  }

  .feature-pill-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
    color: #007497;
    font-size: 13.5px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 12px 28px;
    border-radius: 9999px;
    text-decoration: none;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
    transition: transform 0.2s ease, background 0.2s ease;
  }

  .feature-pill-btn:hover {
    background: #eef7f5;
    transform: translateY(-2px);
  }

  .carousel-nav-arrows {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 2.5rem 0 1.5rem;
  }

  .nav-arrow {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1.5px solid rgba(255, 255, 255, 0.65);
    background: transparent;
    color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .nav-arrow:hover {
    background: rgba(255, 255, 255, 0.2);
    border-color: #ffffff;
  }

  .feature-tabs {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    padding-top: 1.25rem;
  }

  .tab-btn {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.7);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    padding: 6px 0;
    position: relative;
    text-align: left;
    transition: color 0.2s ease;
  }

  .tab-btn.active {
    color: #ffffff;
  }

  .tab-btn.active::after {
    content: '';
    position: absolute;
    bottom: -1.3rem;
    left: 0;
    right: 0;
    height: 3px;
    background: #ffffff;
  }

  /* Right Media Side */
  .feature-media-side {
    position: relative;
    display: flex;
    align-items: center;
    background: #ffffff;
    overflow: hidden;
  }

  .media-container {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    display: flex;
  }

  .feature-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .accent-mint-backdrop {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 45%;
    height: 60%;
    background: #e5f6f3;
    z-index: 1;
    pointer-events: none;
  }

  .feature-circle-curve {
    position: absolute;
    right: -40px;
    top: 50%;
    transform: translateY(-50%);
    width: 320px;
    height: 320px;
    z-index: 3;
    pointer-events: none;
    opacity: 0.6;
  }

  /* SECTION 3: Featured News */
  .section-featured-news {
    background: #f7faf9;
    padding: 4rem 0 5rem;
    border-top: 1px solid #e4f2ee;
  }

  .news-container {
    max-width: 1280px;
    margin: 0 auto;
  }

  .news-header {
    display: grid;
    grid-template-columns: 60px 1fr 100px;
    gap: 1.5rem;
    align-items: flex-start;
    margin-bottom: 3rem;
  }

  .news-icon-badge {
    width: 52px;
    height: 52px;
    background: #007497;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .news-icon-badge img {
    filter: brightness(0) invert(1);
  }

  .news-kicker {
    display: block;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #007497;
    margin-bottom: 6px;
  }

  .news-title {
    font-size: 26px;
    line-height: 1.3;
    font-weight: 800;
    color: #0f1720;
    margin: 0;
  }

  .news-grid-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2.5rem;
    align-items: stretch;
  }

  .news-featured-card {
    background: #ffffff;
    border: 1px solid #d8ede7;
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .news-card-inner {
    text-decoration: none;
    color: inherit;
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .news-img-wrap {
    aspect-ratio: 16 / 10;
    overflow: hidden;
    background: #eef2f5;
  }

  .news-hero-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.3s ease;
  }

  .news-card-inner:hover .news-hero-img {
    transform: scale(1.03);
  }

  .news-lead-body {
    padding: 1.75rem 2rem 2rem;
    display: flex;
    flex-direction: column;
    flex-grow: 1;
  }

  .news-list-col {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .news-item-card {
    background: #ffffff;
    border: 1px solid #d8ede7;
    border-radius: 6px;
    padding: 2rem 2rem;
    display: flex;
    flex-direction: column;
  }

  .news-date {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: #718096;
    margin-bottom: 8px;
  }

  .news-article-title {
    font-size: 19px;
    line-height: 1.35;
    font-weight: 700;
    color: #007497;
    margin: 0 0 10px;
  }

  .news-article-title a {
    color: #007497;
    text-decoration: none;
  }

  .news-article-title a:hover {
    text-decoration: underline;
  }

  .news-snippet {
    font-size: 14.5px;
    line-height: 1.6;
    color: #4a5568;
    margin: 0 0 1.25rem;
  }

  .read-more-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: #007497;
    text-decoration: none;
    margin-top: auto;
  }

  .read-more-link:hover {
    text-decoration: underline;
  }

  /* Responsive styles */
  @media (max-width: 1024px) {
    .feature-banner-inner {
      grid-template-columns: 1fr;
    }

    .feature-content-side {
      padding: 3rem 2rem 2rem;
    }

    .fancy-cards-grid {
      grid-template-columns: repeat(2, 1fr);
    }

    .fancy-card {
      border-right: 1px solid #d8ede7;
      border-bottom: 1px solid #d8ede7;
    }

    .fancy-card:nth-child(2n) {
      border-right: none;
    }

    .fancy-card:nth-last-child(-n+2) {
      border-bottom: none;
    }

    .news-grid-row {
      grid-template-columns: 1fr;
    }

    .grid-line-v1, .grid-line-v2 {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .find-head-row,
    .news-header {
      grid-template-columns: 1fr;
      gap: 1rem;
    }

    .arrow-col {
      display: none;
    }

    .connect-locally-block {
      flex-direction: column;
      padding: 2rem 1rem;
    }

    .connect-form {
      flex-direction: column;
      align-items: flex-start;
    }

    .feature-headline {
      font-size: 24px;
    }

    .feature-tabs {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.75rem;
    }
  }
</style>
