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
  <div class="ad-footer-inner">
    {#if !narrow}
      <nav class="ad-footer-primary" aria-label="Media">
        {#each columns[0].links as link}
          <a href={link.href}>{link.label}</a>
        {/each}
        <span class="ad-footer-ar" lang="ar" dir="rtl">درعكو العربية</span>
      </nav>

      <hr />

      <nav class="ad-footer-links" aria-label="More">
        <a href="/register" data-sveltekit-reload>Become a member</a>
        <a href="/login" data-sveltekit-reload>Log in</a>
        {#each columns.slice(1) as col}
          {#each col.links as link}
            <a href={link.href}>{link.label}</a>
          {/each}
        {/each}
      </nav>
    {/if}

    <p class="ad-footer-copy">Arabic Diraco &copy; {year} &middot; Part of <a href={diracoSite}>DIRACO</a></p>
  </div>
</footer>

<style>
  .ad-footer {
    margin-top: auto;
    background: #ffffff;
    border-top: 1px solid var(--ad-line);
    color: #737373;
    font-size: 0.75rem;
  }

  .ad-footer-inner {
    max-width: 61rem;
    margin: 0 auto;
    padding: 1.25rem 1.25rem 1.5rem;
  }

  .narrow .ad-footer-inner {
    max-width: 40rem;
  }

  .ad-footer nav {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.25rem;
    row-gap: 0.375rem;
  }

  .ad-footer a {
    color: inherit;
    text-decoration: none;
  }

  .ad-footer a:hover {
    text-decoration: underline;
  }

  .ad-footer-primary {
    font-size: 0.8125rem;
  }

  .ad-footer-ar {
    font-size: 0.8125rem;
  }

  .ad-footer hr {
    border: 0;
    border-top: 1px solid var(--ad-line);
    margin: 0.625rem 0;
  }

  .ad-footer-copy {
    margin: 1.25rem 0 0;
  }

  .narrow .ad-footer-copy {
    margin-top: 0;
  }
</style>
