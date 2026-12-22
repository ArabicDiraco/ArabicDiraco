<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import CoverArt from '$components/audio/CoverArt.svelte';
  import type { StickerName } from '$lib/stickers';
  import type { Podcast } from '@arabicdiraco/sdk';

  export let data;

  const categories: { name: string; key: string; sticker: StickerName }[] = [
    { name: 'News & Politics', key: 'News', sticker: 'news' },
    { name: 'Business', key: 'Business', sticker: 'markets' },
    { name: 'Technology', key: 'Technology', sticker: 'technology' },
    { name: 'Culture & Arts', key: 'Culture', sticker: 'oud' },
    { name: 'Science', key: 'Science', sticker: 'science' }
  ];

  $: podcasts = (data.podcasts ?? []) as Podcast[];
  $: filtered = !!data.selectedCategory || !!data.searchQuery;
  $: featured = !filtered ? podcasts[0] : undefined;
  $: popular = filtered ? podcasts : podcasts.slice(1, 5);
  $: mostListened = [...podcasts].sort((a, b) => (b.subscriberCount ?? 0) - (a.subscriberCount ?? 0)).slice(0, 6);
  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
  $: categoryName = categories.find((c) => c.key === data.selectedCategory)?.name ?? data.selectedCategory;

  function author(p: Podcast): string {
    return p.authorName || p.creatorName || p.creator?.displayName || 'Arabic Diraco';
  }

  function countIn(key: string): number {
    return podcasts.filter((p) => p.category === key).length;
  }

  function plural(n: number, word: string): string {
    return `${n} ${word}${n === 1 ? '' : 's'}`;
  }

  function fmtCount(n: number): string {
    return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${n}`;
  }

  function pageHref(page: number): string {
    const q = new URLSearchParams();
    if (data.selectedCategory) q.set('category', data.selectedCategory);
    if (data.searchQuery) q.set('q', data.searchQuery);
    q.set('page', String(page));
    return `/podcasts?${q}`;
  }
</script>

<SeoHead
  title="Podcasts — Arabic Diraco"
  description="Podcast shows and episodes on Arabic Diraco, by category."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Podcasts</h1>
    </div>

  </header>

  {#if featured}
    <a class="feature" href="/podcasts/{featured.slug}">
      <div class="feature-text">
        <p class="feature-kicker">Featured show</p>
        <h2 class="feature-title">{featured.title}</h2>
        <p class="feature-by">{author(featured)}</p>
        {#if featured.description}<p class="feature-desc">{featured.description}</p>{/if}
        <span class="au-pill">
          <span class="au-pill-icon"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
          {plural(featured.totalEpisodes, 'episode')}
        </span>
      </div>
      <div class="feature-art"><CoverArt title={featured.title} image={featured.coverImageUrl} /></div>
    </a>
  {/if}

  <section class="au-section" aria-labelledby="cat-h">
    <div class="au-section-head">
      <h2 class="au-section-title" id="cat-h">Top categories</h2>
      {#if data.selectedCategory}<a class="au-see-all" href="/podcasts">All shows</a>{/if}
    </div>
    <div class="cats">
      {#each categories as cat}
        <a class="cat" class:active={data.selectedCategory === cat.key} href="/podcasts?category={cat.key}">
          <span class="cat-art"><Sticker name={cat.sticker} size="78%" /></span>
          <span class="cat-name">{cat.name}</span>
          {#if !filtered && countIn(cat.key)}<span class="cat-count">{plural(countIn(cat.key), 'podcast')}</span>{/if}
        </a>
      {/each}
    </div>
  </section>

  {#if podcasts.length === 0}
    <div class="au-section">
      <EmptyState
        sticker="podcast"
        title={filtered ? 'No matching podcasts' : 'No podcasts yet'}
        description={data.searchQuery ? `Nothing matches “${data.searchQuery}”. Try another word.` : filtered ? 'There are no shows in this category yet.' : 'New shows appear here as soon as they are published.'}
      />
    </div>
  {:else}
    <section class="au-section" aria-labelledby="pop-h">
      <div class="au-section-head">
        <h2 class="au-section-title" id="pop-h">
          {#if data.searchQuery}Results for “{data.searchQuery}”{:else if data.selectedCategory}{categoryName}{:else}Popular podcasts{/if}
        </h2>
      </div>
      <div class="cards">
        {#each popular as p}
          <article class="card">
            <a class="card-art" href="/podcasts/{p.slug}" aria-label={p.title}>
              <CoverArt title={p.title} image={p.coverImageUrl} />
              <span class="au-pill card-pill">
                <span class="au-pill-icon"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>
                {plural(p.totalEpisodes, 'episode')}
              </span>
            </a>
            <div class="card-foot">
              <div class="card-text">
                <h3 class="card-title"><a href="/podcasts/{p.slug}">{p.title}</a></h3>
                <p class="card-sub">{p.category || author(p)}</p>
              </div>
              <a class="au-round sm" href="/podcasts/{p.slug}" aria-label="Open {p.title}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </a>
            </div>
          </article>
        {/each}
      </div>
    </section>

    {#if !filtered && mostListened.length}
      <section class="au-section" aria-labelledby="most-h">
        <div class="au-section-head">
          <h2 class="au-section-title" id="most-h">Most listened</h2>
        </div>
        <ul class="au-list">
          {#each mostListened as p, i}
            <li class="au-row">
              <div class="au-row-art"><CoverArt title={p.title} image={p.coverImageUrl} /></div>
              <div class="au-row-main">
                <h3 class="au-row-title"><a href="/podcasts/{p.slug}">{p.title}</a></h3>
                <p class="au-meta">
                  <span>{p.category || 'Podcast'}</span><span class="sep"></span><span>{fmtCount(p.subscriberCount ?? 0)} followers</span>
                </p>
              </div>
              <a class="au-round sm" class:ghost={i > 0} href="/podcasts/{p.slug}" aria-label="Listen to {p.title}">
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if totalPages > 1}
      <nav class="pagination" aria-label="Podcast pages">
        {#if data.currentPage > 1}<a href={pageHref(data.currentPage - 1)} class="page-btn">Previous</a>{/if}
        <span class="page-info">Page {data.currentPage} of {totalPages}</span>
        {#if data.currentPage < totalPages}<a href={pageHref(data.currentPage + 1)} class="page-btn">Next</a>{/if}
      </nav>
    {/if}
  {/if}
</div>

<style>
  .feature {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 17rem);
    gap: 2rem;
    align-items: center;
    padding: 2rem 2.25rem;
    border-radius: 1rem;
    background: var(--ad-band);
    color: inherit;
    text-decoration: none;
    transition: background 0.15s ease;
  }

  .feature:hover {
    background: var(--ad-fill-hover);
  }

  .feature-kicker {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ad-muted);
  }

  .feature-title {
    margin: 0.5rem 0 0;
    font-family: var(--ad-heading-font);
    font-size: clamp(1.625rem, 3vw, 2.25rem);
    font-weight: 800;
    color: var(--ad-navy);
  }

  .feature-by {
    margin: 0.25rem 0 0;
    font-size: 1rem;
    color: var(--ad-muted);
  }

  .feature-desc {
    margin: 1rem 0 1.5rem;
    max-width: 34rem;
    font-size: 1rem;
    line-height: 1.6;
    color: var(--ad-text);
  }

  .cats {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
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
    font-size: 1rem;
    font-weight: 700;
    color: var(--ad-navy);
  }

  .cat-count {
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.75rem;
  }

  .card-art {
    position: relative;
    display: block;
  }

  .card-pill {
    position: absolute;
    left: 0.75rem;
    bottom: 0.75rem;
  }

  .card-foot {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.875rem;
  }

  .card-text {
    min-width: 0;
  }

  .card-title {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-size: 1.125rem;
    font-weight: 700;
    color: var(--ad-navy);
  }

  .card-title a {
    color: inherit;
    text-decoration: none;
  }

  .card-sub {
    margin: 0.25rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    margin-top: 3rem;
    padding-top: 2rem;
    border-top: 1px solid var(--ad-line);
  }

  .page-btn {
    padding: 0.5rem 1.25rem;
    border-radius: 0.5rem;
    background: var(--ad-band);
    color: var(--ad-navy);
    font-weight: 600;
    font-size: 0.875rem;
    text-decoration: none;
  }

  .page-info {
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  @media (max-width: 900px) {
    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .cats {
      display: flex;
      overflow-x: auto;
      scrollbar-width: none;
      margin: 0 -1.25rem;
      padding: 0.25rem 1.25rem 0.75rem;
    }

    .cat {
      flex: 0 0 8.5rem;
    }
  }

  @media (max-width: 640px) {
    .feature {
      grid-template-columns: minmax(0, 1fr) 7.5rem;
      gap: 1rem;
      padding: 1.25rem;
      margin-inline: -1.25rem;
      border-radius: 0;
    }

    .feature-desc {
      display: none;
    }

    .feature-by {
      margin-bottom: 1rem;
    }

    .cards {
      gap: 1.25rem 1rem;
    }

    .card-title {
      font-size: 1rem;
    }

    .card-pill {
      left: 0.5rem;
      bottom: 0.5rem;
      font-size: 0.75rem;
    }
  }
</style>
