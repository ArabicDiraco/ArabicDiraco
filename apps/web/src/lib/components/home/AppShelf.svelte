<script lang="ts">
  /** Pictures of the iPhone app between the stories on the home page. All of them, and the App Store, are on /app. */
  import { isReal, screenUrl, type AppScreen } from '$lib/app-screens';

  const screens: { screen: AppScreen; title: string; text: string; alt: string }[] = [
    { screen: 'markets', title: 'Markets', text: 'What went up and down today.', alt: 'indexes, top gainers and top losers' },
    { screen: 'stock', title: 'Stocks and coins', text: 'Each one has its own page and chart.', alt: 'the page of Apple with its price and chart' },
    { screen: 'bank', title: 'Diraco Pay', text: 'Accounts, cards and payment links. Shown with test money.', alt: 'a test account with its balance and shortcuts' },
    { screen: 'stickers', title: 'Stickers', text: 'Our own pack, to share with friends.', alt: 'the sticker pack' }
  ];
  const allReal = screens.every((s) => isReal(s.screen));
</script>

<section class="au-section" aria-labelledby="app-shelf">
  <div class="au-section-head">
    <h2 class="au-section-title" id="app-shelf">The iPhone app</h2>
    <a class="au-see-all" href="/app">See the app</a>
  </div>
  <ul class="shelf">
    {#each screens as s}
      <li>
        <a href="/app">
          <div class="shot">
            <img src={screenUrl(s.screen)} alt="{s.title} in the app: {s.alt}" width="780" height="1688" loading="lazy" decoding="async" />
          </div>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
        </a>
      </li>
    {/each}
  </ul>
  {#if !allReal}<p class="note">Design preview: the finished app may look a little different.</p>{/if}
</section>

<style>
  .shelf {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  .shot {
    height: 22rem;
    padding: 1.25rem 1.25rem 0;
    border-radius: var(--radius-lg);
    background: var(--ad-band);
    overflow: hidden;
    transition: background 0.15s ease;
  }

  a:hover .shot {
    background: var(--ad-fill-hover);
  }

  img {
    display: block;
    width: 100%;
    max-width: 15rem;
    height: auto;
    margin-inline: auto;
    border: 0.3rem solid var(--ad-ink);
    border-radius: 1.9rem;
  }

  h3 {
    margin: 0.875rem 0 0.25rem;
    font-size: 1rem;
  }

  p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .note {
    margin-top: 1rem;
  }

  @media (max-width: 960px) {
    /* A row to swipe, as the other shelves. It ends at the edge of the screen. */
    .shelf {
      display: flex;
      gap: 1rem;
      margin-inline: calc(-1 * var(--gutter));
      padding-inline: var(--gutter);
      overflow-x: auto;
      scroll-snap-type: x proximity;
      scroll-padding-inline: var(--gutter);
      scrollbar-width: none;
    }

    .shelf::-webkit-scrollbar {
      display: none;
    }

    li {
      flex: 0 0 15rem;
      scroll-snap-align: start;
    }
  }
</style>
