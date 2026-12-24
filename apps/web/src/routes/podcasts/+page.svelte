<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import ContinueListening from '$components/audio/ContinueListening.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import PlayRow from '$components/audio/PlayRow.svelte';
  import { count, episodeCover, episodeHref, episodeTrack, howLong, shortDay, showAuthor, showCover, showHref } from '$lib/listen';
  import type { StickerName } from '$lib/stickers';

  export let data;

  const stickers: Record<string, StickerName> = {
    News: 'news',
    Business: 'markets',
    Technology: 'technology',
    Culture: 'oud',
    Science: 'science',
    Property: 'home',
    Crypto: 'to-the-moon'
  };

  $: filtered = !!data.category || !!data.query;

  function pageHref(page: number): string {
    const q = new URLSearchParams();
    if (data.category) q.set('category', data.category);
    if (data.query) q.set('q', data.query);
    if (page > 1) q.set('page', String(page));
    return `/podcasts${q.size ? `?${q}` : ''}`;
  }
</script>

<SeoHead
  title="Podcasts from the Gulf and the world — Arabic Diraco"
  description="Listen to podcasts from the Emirates, Saudi Arabia and the rest of the world, in English and Arabic: news, business, property, culture and science."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Podcasts</h1>
      <p class="lead">Shows in English and Arabic. New episodes come in by themselves, and this browser remembers where you stopped.</p>
    </div>
  </header>

  {#if !filtered && data.page === 1}<ContinueListening type="podcast" most={3} />{/if}

  {#if data.today}
    {@const show = data.today}
    <a class="feature" href={showHref(show)}>
      <div class="feature-text">
        <p class="ad-kicker">Show of the day</p>
        <h2 class="feature-title" dir="auto">{show.title}</h2>
        <p class="feature-by" dir="auto">{showAuthor(show)}</p>
        {#if show.description}<p class="feature-desc" dir="auto">{show.description}</p>{/if}
      </div>
      <div class="feature-art"><CoverArt title={show.title} image={showCover(show)} size={560} /></div>
    </a>
  {/if}

  {#if data.newest.length}
    <section class="au-section" aria-labelledby="new-h">
      <div class="au-section-head"><h2 class="au-section-title" id="new-h">New episodes</h2></div>
      <ul class="au-list">
        {#each data.newest as { episode, show } (episode.id)}
          <PlayRow
            wrap
            title={episode.title}
            href={episodeHref(episode, show)}
            image={episodeCover(episode, show)}
            by={show.title}
            details={[shortDay(episode.publishedAtUtc), howLong(episode.durationSeconds)]}
            track={episodeTrack(episode, show)}
          />
        {/each}
      </ul>
    </section>
  {/if}

  {#if data.kinds.length > 1}
    <section class="au-section" aria-labelledby="cat-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="cat-h">What are you in the mood for?</h2>
        {#if filtered}<a class="au-see-all" href="/podcasts">All shows</a>{/if}
      </div>
      <div class="cats" style="--kinds: {data.kinds.length}">
        {#each data.kinds as kind (kind.name)}
          {@const active = data.category === kind.name}
          <a class="cat" class:active aria-current={active ? 'true' : undefined} href="/podcasts?category={encodeURIComponent(kind.name)}" data-sveltekit-noscroll>
            <span class="cat-art"><Sticker name={stickers[kind.name] ?? 'podcast'} size="78%" /></span>
            <span class="cat-name">{kind.name}</span>
            <span class="cat-count">{count(kind.count, 'show')}</span>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.shows.length}
    <section class="au-section" aria-labelledby="shows-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="shows-h">
          {#if data.query}{count(data.totalCount, 'show')} for “{data.query}”{:else if data.category}{data.category}{:else}All shows{/if}
        </h2>
        {#if data.query}<a class="au-see-all" href="/podcasts">All shows</a>{/if}
      </div>
      <div class="cards">
        {#each data.shows as p (p.id)}
          <a class="card" href={showHref(p)}>
            <CoverArt title={p.title} image={showCover(p)} size={440} />
            <h3 class="card-title" dir="auto">{p.title}</h3>
            <p class="card-sub" dir="auto">{showAuthor(p)}</p>
          </a>
        {/each}
      </div>
    </section>

    {#if data.pages > 1}
      <nav class="pages" aria-label="More shows">
        {#if data.page > 1}<a class="ad-btn ad-btn--outline ad-btn--auto" href={pageHref(data.page - 1)}>Previous</a>{/if}
        <span>Page {data.page} of {data.pages}</span>
        {#if data.page < data.pages}<a class="ad-btn ad-btn--outline ad-btn--auto" href={pageHref(data.page + 1)}>Next</a>{/if}
      </nav>
    {/if}

    <p class="about">
      The makers of these shows publish them for every podcast app. The sound comes straight from them. Do you make one yourself, or do
      you miss a show? <a href="/support#write">Write to us</a>.
    </p>
  {:else}
    <div class="au-section">
      <EmptyState
        sticker="podcast"
        title={filtered ? 'No show like that' : 'No shows right now'}
        description={filtered ? 'Look through all the shows, or try another word.' : 'The makers of our shows don’t answer at the moment. Try again in a minute.'}
        actionLabel={filtered ? 'All shows' : 'Listen to the radio'}
        actionHref={filtered ? '/podcasts' : '/radio'}
      />
    </div>
  {/if}
</div>

<style>
  .lead {
    max-width: 34rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .feature {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 14rem);
    gap: 2rem;
    align-items: center;
    padding: 1.75rem 2.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
    color: inherit;
    text-decoration: none;
    transition: background 0.15s ease;
  }

  .feature:hover {
    background: var(--ad-fill-hover);
  }

  .feature .ad-kicker {
    margin: 0;
  }

  .feature-title {
    margin: 0.5rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.5rem, 3vw, 2.25rem);
    font-weight: 800;
    line-height: 1.15;
    text-align: left;
    color: var(--ad-navy);
  }

  .feature-by {
    margin: 0.375rem 0 0;
    text-align: left;
    color: var(--ad-muted);
  }

  .feature-desc {
    display: -webkit-box;
    max-width: 36rem;
    margin: 1rem 0 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    line-height: 1.6;
    color: var(--ad-text);
  }

  .cats {
    display: grid;
    grid-template-columns: repeat(var(--kinds), minmax(0, 11rem));
    gap: 1.25rem;
  }

  .cat {
    display: flex;
    flex-direction: column;
    color: inherit;
    text-decoration: none;
  }

  .cat-art {
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    border-radius: var(--radius-lg);
    background: var(--ad-band);
    transition: background 0.15s ease;
  }

  .cat:hover .cat-art {
    background: var(--ad-fill-hover);
  }

  .cat.active .cat-art {
    box-shadow: inset 0 0 0 2px var(--ad-ink);
  }

  .cat-name {
    margin-top: 0.75rem;
    font-family: var(--ad-heading-font);
    font-weight: 700;
    color: var(--ad-navy);
  }

  .cat-count {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 2rem 1.5rem;
  }

  .card {
    min-width: 0;
    color: inherit;
    text-decoration: none;
  }

  .card-title {
    display: -webkit-box;
    margin: 0.75rem 0 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-family: var(--ad-heading-font);
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.3;
    text-align: left;
    color: var(--ad-navy);
  }

  .card:hover .card-title {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .card-sub {
    margin: 0.25rem 0 0;
    overflow: hidden;
    font-size: 0.875rem;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ad-muted);
  }

  .pages {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    margin-top: 2.5rem;
    color: var(--ad-muted);
  }

  .about {
    max-width: 42rem;
    margin: 3rem 0 0;
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .about a {
    font-weight: 600;
    color: var(--ad-palm);
  }

  @media (max-width: 900px) {
    .cats {
      display: flex;
      margin: 0 calc(-1 * var(--gutter));
      padding: 0.25rem var(--gutter) 0.75rem;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .cat {
      flex: 0 0 8rem;
    }
  }

  @media (max-width: 640px) {
    .feature {
      grid-template-columns: minmax(0, 1fr) 7rem;
      gap: 1rem;
      margin-inline: -1.25rem;
      padding: 1.25rem;
      border-radius: 0;
    }

    .feature-desc {
      display: none;
    }

    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.5rem 1rem;
    }

    .card-title {
      font-size: 1rem;
    }
  }
</style>
