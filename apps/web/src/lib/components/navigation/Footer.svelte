<script lang="ts">
  import { env } from '$env/dynamic/public';

  /** Narrow footer for sign-in and form pages (640px), wide elsewhere (1152px). */
  export let narrow = false;
  const year = new Date().getFullYear();
  const diracoSite = (env.PUBLIC_DIRACO_SITE_URL || 'https://diraco.com').replace(/\/+$/, '');

  const columns = [
    {
      title: 'Media',
      links: [
        { label: 'News', href: '/news' },
        { label: 'Podcasts', href: '/podcasts' },
        { label: 'Live Radio', href: '/radio' },
        { label: 'TV', href: '/tv' },
        { label: 'Books', href: '/books' },
        { label: 'Audio', href: '/audio' }
      ]
    },
    {
      title: 'Explore',
      links: [
        { label: 'Discover', href: '/discover' },
        { label: 'Creators', href: '/creators' },
        { label: 'Search', href: '/search' },
        { label: 'My library', href: '/saved' }
      ]
    },
    {
      title: 'DIRACO',
      links: [
        { label: 'About', href: `${diracoSite}/about` },
        { label: 'Our Investments', href: `${diracoSite}/investments` },
        { label: 'Our Group', href: `${diracoSite}/group` },
        { label: 'Corporate Strategy', href: `${diracoSite}/strategy` },
        { label: 'Contact', href: `${diracoSite}/contact` }
      ]
    }
  ];
</script>

<footer class="ad-footer" class:narrow>
  {#if !narrow}
    <div class="ad-footer-main">
      <div class="ad-footer-brand">
        <a href="/" aria-label="Arabic Diraco home">
          <img src="/brand/arabic-diraco-logo.svg" alt="Arabic Diraco" />
        </a>
        <p>
          Independent news, podcasts, live radio and books from across the Arab world and beyond.
        </p>
      </div>

      {#each columns as col}
        <nav class="ad-footer-col" aria-label={col.title}>
          <h2>{col.title}</h2>
          <ul>
            {#each col.links as link}
              <li><a href={link.href}>{link.label}</a></li>
            {/each}
          </ul>
        </nav>
      {/each}
    </div>
  {/if}

  <div class="ad-footer-bottom">
    <span>&copy; {year} Arabic Diraco. Part of <a href={diracoSite}>DIRACO</a>.</span>
    <span class="ad-footer-ar" lang="ar" dir="rtl">درعكو العربية</span>
  </div>
</footer>

<style>
  .ad-footer {
    margin-top: auto;
    background: var(--ad-band);
    border-top: 1px solid var(--ad-line);
    color: var(--ad-muted);
  }

  .ad-footer-main {
    max-width: 72rem;
    margin: 0 auto;
    padding: 3rem 1.25rem 2rem;
    display: grid;
    grid-template-columns: 1.6fr repeat(3, 1fr);
    gap: 2rem;
  }

  .ad-footer-brand img {
    height: 2.5rem;
    width: auto;
    display: block;
  }

  .ad-footer-brand p {
    margin: 1rem 0 0;
    max-width: 22rem;
    font-size: 0.875rem;
    line-height: 1.6;
  }

  .ad-footer-col h2 {
    margin: 0 0 0.875rem;
    font-family: var(--ad-heading-font);
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ad-navy);
  }

  .ad-footer-col ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .ad-footer a {
    color: var(--ad-text);
    font-size: 0.875rem;
    text-decoration: none;
  }

  .ad-footer a:hover {
    color: var(--ad-palm);
    text-decoration: underline;
  }

  .ad-footer-bottom {
    width: calc(100% - 2.5rem);
    max-width: 69.5rem;
    margin: 0 auto;
    padding: 1rem 0;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    font-size: 0.75rem;
    border-top: 1px solid var(--ad-line);
  }

  .ad-footer-bottom a {
    font-size: inherit;
    color: inherit;
    font-weight: 600;
  }

  .narrow .ad-footer-bottom {
    max-width: 37.5rem;
    border-top: none;
  }

  @media (max-width: 900px) {
    .ad-footer-main {
      grid-template-columns: repeat(3, 1fr);
    }

    .ad-footer-brand {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 520px) {
    .ad-footer-main {
      grid-template-columns: 1fr 1fr;
      padding-top: 2rem;
      gap: 1.5rem;
    }
  }
</style>
