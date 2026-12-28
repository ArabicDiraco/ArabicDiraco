<script lang="ts">
  import { onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import SaveButton from '$components/social/SaveButton.svelte';
  import ShareButton from '$components/social/ShareButton.svelte';
  import BookCover from '$components/books/BookCover.svelte';
  import { bookAuthor, bookYear, chapterNumber, readingTime, type SiteBook, type SiteChapter } from '$lib/books';
  import { placeIn, type Reading } from '$lib/stores/reading';

  export let data;

  $: book = data.book as SiteBook;
  $: chapters = data.chapters as SiteChapter[];
  $: author = bookAuthor(book);
  $: slug = book.slug || book.id;

  // Members of our own API have it in their account, everybody has it in their own browser.
  let here: Reading | undefined;
  let mounted = false;
  onMount(() => (mounted = true));
  $: here = mounted ? placeIn(slug) : undefined;

  $: next = here?.chapter ?? data.progress?.chapterId ?? chapters.find((c) => c.chapterNumber === data.progress?.chapterNumber)?.id ?? chapters[0]?.id;
  $: done = here?.done ?? (data.progress ? Math.round(data.progress.percentage) : null);
  $: facts = [
    book.genre,
    book.free ? bookYear(book.free.year) : null,
    book.estimatedReadingTimeMinutes ? `Takes ${readingTime(book.estimatedReadingTimeMinutes)} to read` : null
  ].filter(Boolean);

  $: schema = {
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: book.title,
    description: book.description,
    author: { '@type': 'Person', name: author },
    ...(book.free?.translator && { translator: { '@type': 'Person', name: book.free.translator } }),
    ...(book.free && { isAccessibleForFree: true, datePublished: String(book.free.year).padStart(4, '0') }),
    ...(book.coverImageUrl && { image: book.coverImageUrl }),
    ...(book.isbn && { isbn: book.isbn }),
    ...(book.pageCount && { numberOfPages: book.pageCount }),
    inLanguage: book.language ?? 'en'
  };
</script>

<SeoHead
  title="{book.title} by {author} — Arabic Diraco"
  description={book.description || `Read ${book.title} on Arabic Diraco.`}
  image={book.coverImageUrl}
  type="book"
  {schema}
/>

<div class="page">
  <a href="/books" class="ad-back">Books</a>

  <header>
    <div class="cover"><BookCover title={book.title} {author} image={book.coverImageUrl} /></div>

    <div class="info">
      <h1>{book.title}</h1>
      <p class="by">{author}{#if book.free?.translator}, translated by {book.free.translator}{/if}</p>
      {#if book.description}<p class="text">{book.description}</p>{/if}
      <ul class="facts">
        {#each facts as fact}<li>{fact}</li>{/each}
      </ul>

      {#if done !== null && done > 0}
        <div class="done">
          <div class="bar" role="progressbar" aria-label="How far you are in this book" aria-valuenow={done} aria-valuemin="0" aria-valuemax="100"><span style="width: {done}%"></span></div>
          <p>{done}% read{here ? ` · ${here.chapterName}` : ''}</p>
        </div>
      {/if}

      <div class="actions">
        {#if next}
          <a class="ad-btn ad-btn--auto" href="/books/{slug}/read/{next}">{here || data.progress ? 'Continue reading' : 'Start reading'}</a>
        {/if}
        {#if data.listen}<a class="ad-btn ad-btn--outline ad-btn--auto" href={data.listen}>Listen to it</a>{/if}
        <SaveButton contentId={book.id} contentType="Book" isSaved={data.social.isSaved} title={book.title} {slug} {author} />
        <ShareButton title={book.title} contentId={book.id} contentType="Book" count={data.social.shareCount} />
      </div>
    </div>
  </header>

  {#if chapters.length}
    <section aria-labelledby="chapters-h">
      <h2 class="au-section-title" id="chapters-h">{chapters.length === 1 ? '1 chapter' : `${chapters.length} chapters`}</h2>
      <ol>
        {#each chapters as c, i (c.id)}
          {@const n = chapterNumber(c)}
          {#if c.part && c.part !== chapters[i - 1]?.part}<li class="part">{c.part}</li>{/if}
          <li>
            <a href="/books/{slug}/read/{c.id}" aria-current={here?.chapter === c.id ? 'true' : undefined}>
              <span class="name">{#if n !== null}<span class="number">{n}</span>{/if}{c.title}</span>
              {#if here?.chapter === c.id}<span class="you">You are here</span>{:else if c.estimatedReadMinutes}<span class="time">{c.estimatedReadMinutes} min</span>{/if}
            </a>
          </li>
        {/each}
      </ol>
    </section>
  {:else}
    <p class="text">The text of this book is not on the website yet.</p>
  {/if}

  {#if book.free}
    <p class="source">
      The copyright of this book has ended, so everyone may read and share it.
      <a href={book.free.source} rel="noopener" target="_blank">Where this text comes from</a>
    </p>
  {/if}
</div>

<style>
  .page {
    max-width: 860px;
    margin: 0 auto;
    padding: 1.5rem var(--gutter) 4rem;
  }

  header {
    display: grid;
    grid-template-columns: 13rem minmax(0, 1fr);
    gap: 2.5rem;
    align-items: start;
    margin: 0.5rem 0 3rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.75rem, 4vw, 2.5rem);
    line-height: 1.12;
  }

  .by {
    margin: 0.5rem 0 0;
    font-size: 1.0625rem;
    color: var(--ad-muted);
  }

  .text {
    margin: 1.125rem 0 0;
    line-height: 1.6;
  }

  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .done {
    max-width: 24rem;
    margin-top: 1.25rem;
  }

  .bar {
    height: 6px;
    border-radius: 999px;
    background: var(--ad-fill-hover);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--ad-ink);
  }

  .done p {
    margin: 0.5rem 0 0;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.625rem;
    margin-top: 1.5rem;
  }

  ol {
    margin: 0.75rem 0 0;
    padding: 0;
    list-style: none;
  }

  ol li:not(.part) + li:not(.part) {
    border-top: 1px dashed var(--ad-line);
  }

  .part {
    margin-top: 1.5rem;
    padding: 0.5rem 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--ad-muted);
  }

  ol a {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1.25rem;
    min-height: 2.75rem;
    padding: 0.75rem 0;
    color: var(--ad-text);
    text-decoration: none;
  }

  ol a:hover .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .name {
    min-width: 0;
    line-height: 1.45;
  }

  .number {
    display: inline-block;
    min-width: 2.25rem;
    color: var(--ad-muted);
    font-variant-numeric: tabular-nums;
  }

  .time,
  .you {
    flex: none;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .you {
    font-weight: 600;
    color: var(--ad-ink);
  }

  .source {
    margin: 2.5rem 0 0;
    font-size: 0.875rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .source a {
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  @media (max-width: 640px) {
    header {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.5rem;
    }

    .cover {
      width: 9.5rem;
    }

    .actions :global(.ad-btn) {
      width: 100%;
    }
  }
</style>
