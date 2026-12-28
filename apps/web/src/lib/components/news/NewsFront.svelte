<script lang="ts">
  /**
   * Front page of the news section (also used on `/` and per category):
   * - Default (`/news`): breaking bar, date + title, section tabs, Recommended, Cover story + Latest, More stories.
   * - `leadWithCover` (`/`): leads immediately with Cover story + Latest at the top of the screen,
   *   then Breaking, the sections, something for today, the news by subject with more stories, and pictures of the app.
   */
  import type { Article } from '@arabicdiraco/sdk';
  import AppShelf from '$components/home/AppShelf.svelte';
  import SectionShelf from '$components/home/SectionShelf.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import BreakingTicker from './BreakingTicker.svelte';
  import CoverStory from './CoverStory.svelte';
  import NewsThumb from './NewsThumb.svelte';
  import StoryRow from './StoryRow.svelte';
  import { ARABIC, categoryHref, newsCategories, todayLine, type Lang } from '$lib/news/articleView';
  import { newsWords } from '$lib/news/words';

  export let title = 'News';
  export let category = '';
  export let articles: Article[] = [];
  export let featured: Article[] = [];
  export let breaking: Article[] = [];
  export let totalCount = 0;
  export let currentPage = 1;
  export let pageSize = 12;
  export let query = '';
  export let basePath: string | null = null;
  export let leadWithCover = false;
  /** What the first page is about, for screen readers and search engines: people see the cover story at once. */
  export let heading = '';

  $: lang = (category === ARABIC ? 'ar' : 'en') as Lang;
  $: words = newsWords[lang];
  $: base = basePath ?? categoryHref(category);
  $: totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  $: firstPage = currentPage === 1 && !query;
  $: cover = firstPage ? articles[0] : undefined;
  $: latest = firstPage ? articles.slice(1, 6) : [];
  $: rest = firstPage ? articles.slice(6) : articles;
  $: recommended = firstPage ? featured.filter((a) => a.id !== cover?.id).slice(0, 8) : [];
  $: coverFirst = leadWithCover && firstPage && !!cover;

  function pageHref(p: number): string {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }
</script>

{#if !coverFirst && firstPage && breaking.length > 0}
  <BreakingTicker articles={breaking} />
{/if}

<div class="au-page news" lang={lang === 'ar' ? 'ar' : undefined} dir={lang === 'ar' ? 'rtl' : undefined}>
  {#if coverFirst && cover}
    <!-- Home screen leads directly with Cover story + Latest right below the navbar -->
    <h1 class="sr-only">{heading || title}</h1>
    <section class="au-section nw-top is-lead" aria-labelledby="nw-cover">
      <div>
        <div class="au-section-head">
          <h2 class="au-section-title" id="nw-cover">{words.cover}</h2>
        </div>
        <CoverStory article={cover} {lang} />
      </div>

      {#if latest.length > 0}
        <aside aria-labelledby="nw-latest">
          <div class="au-section-head">
            <h2 class="au-section-title" id="nw-latest">{words.latest}</h2>
            {#if rest.length > 0}<a class="au-see-all" href="#nw-more">{words.more} ↓</a>{/if}
          </div>
          <ul class="au-list one">
            {#each latest as a (a.id)}<StoryRow article={a} {lang} />{/each}
          </ul>
        </aside>
      {/if}
    </section>

    {#if breaking.length > 0}
      <div class="nw-breaking-inline">
        <BreakingTicker articles={breaking} />
      </div>
    {/if}

    <SectionShelf />

    <slot name="today" />

    {#if recommended.length > 0}
      <section class="au-section" aria-labelledby="nw-rec">
        <div class="au-section-head">
          <h2 class="au-section-title" id="nw-rec">{words.recommended}</h2>
        </div>
        <ul class="au-strip">
          {#each recommended as a (a.id)}
            <li><NewsThumb article={a} /></li>
          {/each}
        </ul>
      </section>
    {/if}

    <!-- The stories themselves follow below, with the pages under them. -->
    <section class="au-section" id="nw-more" aria-labelledby="nw-more-title">
      <div class="au-section-head">
        <h2 class="au-section-title" id="nw-more-title">{rest.length > 0 ? words.more : title}</h2>
      </div>
      <nav class="ad-chips" aria-label={words.subjects}>
        {#each newsCategories as c}
          <a class="ad-chip" href={c.slug === '' && basePath ? basePath : categoryHref(c.slug)} class:active={c.slug === category} aria-current={c.slug === category ? 'page' : undefined}>{c.name}</a>
        {/each}
      </nav>
    </section>
  {:else}
    <header class="au-hero">
      <div>
        <p class="nw-date">{todayLine(lang)}</p>
        <h1 class="au-hero-big">{title}</h1>
      </div>
    </header>

    <nav class="ad-chips" aria-label={words.subjects}>
      {#each newsCategories as c}
        <a class="ad-chip" href={c.slug === '' && basePath ? basePath : categoryHref(c.slug)} class:active={c.slug === category} aria-current={c.slug === category ? 'page' : undefined}>{c.name}</a>
      {/each}
    </nav>
  {/if}

  {#if articles.length === 0}
    <div class="nw-empty">
      <EmptyState
        sticker={query ? 'search' : 'news'}
        title={query ? `Nothing found for “${query}”` : words.none}
        description={query ? 'Try another word, or browse the sections above.' : words.noneText}
      />
    </div>
    {#if leadWithCover && !query}<SectionShelf /><slot name="today" /><AppShelf />{/if}
  {:else}
    {#if !coverFirst}
      {#if recommended.length > 0}
        <section class="au-section" aria-labelledby="nw-rec">
          <div class="au-section-head">
            <h2 class="au-section-title" id="nw-rec">{words.recommended}</h2>
          </div>
          <ul class="au-strip">
            {#each recommended as a (a.id)}
              <li><NewsThumb article={a} /></li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if cover}
        <section class="au-section nw-top" aria-labelledby="nw-cover">
          <div>
            <div class="au-section-head">
              <h2 class="au-section-title" id="nw-cover">{words.cover}</h2>
            </div>
            <CoverStory article={cover} {lang} />
          </div>

          {#if latest.length > 0}
            <aside aria-labelledby="nw-latest">
              <div class="au-section-head">
                <h2 class="au-section-title" id="nw-latest">{words.latest}</h2>
                {#if rest.length > 0}<a class="au-see-all" href="#nw-more">{words.more} ↓</a>{/if}
              </div>
              <ul class="au-list one">
                {#each latest as a (a.id)}<StoryRow article={a} {lang} />{/each}
              </ul>
            </aside>
          {/if}
        </section>
      {/if}
    {/if}

    {#if rest.length > 0}
      <section class={coverFirst ? 'nw-stories' : 'au-section'} id={coverFirst ? undefined : 'nw-more'} aria-labelledby="nw-more-title">
        {#if !coverFirst}
          <div class="au-section-head">
            <h2 class="au-section-title" id="nw-more-title">{query ? `Results for “${query}”` : firstPage ? words.more : words.stories}</h2>
          </div>
        {/if}
        <ul class="nw-grid">
          {#each rest as a (a.id)}
            <li><CoverStory article={a} size="sm" {lang} /></li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if totalPages > 1}
      <nav class="nw-pages" aria-label={words.page(currentPage, totalPages)}>
        {#if currentPage > 1}<a class="au-round sm ghost" href={pageHref(currentPage - 1)} aria-label={words.previous}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6" /></svg></a>{/if}
        <span>{words.page(currentPage, totalPages)}</span>
        {#if currentPage < totalPages}<a class="au-round sm" href={pageHref(currentPage + 1)} aria-label={words.next}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6" /></svg></a>{/if}
      </nav>
    {/if}

    {#if coverFirst}<AppShelf />{/if}
  {/if}
</div>

<style>
  .nw-date {
    margin: 0 0 0.375rem;
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .nw-top.is-lead {
    margin-top: 0;
  }

  .nw-breaking-inline {
    margin: 2.5rem calc(-1 * var(--gutter)) 0;
  }

  .nw-stories {
    margin-top: 1.75rem;
  }

  .nw-top {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: 3rem;
    align-items: start;
  }

  .nw-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2.5rem 1.75rem;
  }

  .nw-pages {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    margin-top: 3rem;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .nw-pages svg:dir(rtl) {
    transform: scaleX(-1);
  }

  .nw-empty {
    margin-top: 2rem;
  }

  @media (max-width: 960px) {
    .nw-top {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.5rem;
    }

    .nw-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 560px) {
    .nw-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
