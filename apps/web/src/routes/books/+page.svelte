<script lang="ts">
  import { onMount } from 'svelte';
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import BookCard from '$components/books/BookCard.svelte';
  import BookCover from '$components/books/BookCover.svelte';
  import { GENRES } from '$lib/books';
  import { readingNow, stopReading, type Reading } from '$lib/stores/reading';

  export let data;

  $: books = data.books;
  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
  $: filtered = !!data.selectedGenre || !!data.searchQuery;

  // What someone is reading is only known in their own browser.
  let reading: Reading[] = [];
  onMount(() => (reading = readingNow()));

  function remove(slug: string) {
    stopReading(slug);
    reading = readingNow();
  }

  function href(change: { genre?: string; page?: number }): string {
    const q = new URLSearchParams();
    const genre = 'genre' in change ? change.genre : data.selectedGenre;
    if (genre) q.set('genre', genre);
    if (data.searchQuery) q.set('q', data.searchQuery);
    if (change.page && change.page > 1) q.set('page', String(change.page));
    return `/books${q.size ? `?${q}` : ''}`;
  }
</script>

<SeoHead
  title="Books to read for free — Arabic Diraco"
  description="Classic books to read online for free: The Prophet, The Arabian Nights, Sherlock Holmes, Meditations and more."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Books</h1>
      <p class="lead">Classics you can read here for free, chapter by chapter. This browser remembers where you are.</p>
    </div>
  </header>

  {#if reading.length && !filtered}
    <section aria-labelledby="reading-h">
      <h2 class="au-section-title" id="reading-h">Continue reading</h2>
      <ul class="reading">
        {#each reading.slice(0, 6) as r (r.slug)}
          <li>
            <a href="/books/{r.slug}/read/{r.chapter}">
              <span class="small"><BookCover title={r.title} author={r.author} /></span>
              <span class="where">
                <strong>{r.title}</strong>
                <span>{r.chapterName}</span>
                <span class="bar" aria-hidden="true"><span style="width: {r.done}%"></span></span>
                <span>{r.done}% read</span>
              </span>
            </a>
            <button type="button" on:click={() => remove(r.slug)} aria-label="Remove {r.title} from this list">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <nav class="ad-chips" aria-label="Kinds of books">
    <a href={href({ genre: undefined })} class="ad-chip" class:active={!data.selectedGenre} aria-current={!data.selectedGenre ? 'true' : undefined} data-sveltekit-noscroll>All books</a>
    {#each GENRES as genre}
      {@const active = data.selectedGenre === genre}
      <a href={href({ genre })} class="ad-chip" class:active aria-current={active ? 'true' : undefined} data-sveltekit-noscroll>{genre}</a>
    {/each}
  </nav>

  {#if data.searchQuery}
    <p class="found">{data.totalCount} {data.totalCount === 1 ? 'book' : 'books'} for “{data.searchQuery}”. <a href="/books">Show all books</a></p>
  {/if}

  {#if books.length}
    <div class="grid">
      {#each books as book (book.id)}
        <BookCard {book} />
      {/each}
    </div>

    {#if totalPages > 1}
      <nav class="pages" aria-label="More books">
        {#if data.currentPage > 1}<a class="ad-btn ad-btn--outline ad-btn--auto" href={href({ page: data.currentPage - 1 })}>Previous</a>{/if}
        <span>Page {data.currentPage} of {totalPages}</span>
        {#if data.currentPage < totalPages}<a class="ad-btn ad-btn--outline ad-btn--auto" href={href({ page: data.currentPage + 1 })}>Next</a>{/if}
      </nav>
    {/if}

    <p class="about">
      The copyright of these books has ended, so everyone may read and share them. Most texts were made ready by the volunteers of
      <a href="https://standardebooks.org" rel="noopener" target="_blank">Standard Ebooks</a>. Would you rather listen? Many of them are also
      <a href="/audio">read aloud</a>.
    </p>
  {:else}
    <EmptyState
      sticker="books"
      title={data.searchQuery ? 'No book with those words' : 'No books of this kind yet'}
      description="Look through all the books, or try another word."
      actionLabel="All books"
      actionHref="/books"
    />
  {/if}
</div>

<style>
  .lead {
    max-width: 34rem;
    margin: 0.75rem 0 0;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 2.25rem 1.5rem;
    margin-top: 1.75rem;
  }

  .reading {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
    gap: 1rem;
    margin: 1rem 0 2.25rem;
    padding: 0;
    list-style: none;
  }

  .reading li {
    position: relative;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    background: #ffffff;
    box-shadow: var(--shadow-md);
  }

  .reading li:hover {
    box-shadow: var(--shadow-lg);
  }

  .reading a {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.875rem 3rem 0.875rem 0.875rem;
    color: inherit;
    text-decoration: none;
  }

  .small {
    flex: none;
    width: 3.75rem;
  }

  .where {
    display: grid;
    flex: 1;
    gap: 0.25rem;
    min-width: 0;
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--ad-muted);
  }

  .where strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .bar {
    height: 4px;
    margin-top: 0.25rem;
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

  .reading button {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ad-muted);
    cursor: pointer;
  }

  .reading button:hover {
    color: var(--ad-ink);
  }

  .reading svg {
    width: 1.125rem;
    height: 1.125rem;
  }

  .found,
  .about {
    font-size: 0.875rem;
    line-height: 1.55;
    color: var(--ad-muted);
  }

  .found {
    margin: 1.25rem 0 0;
  }

  .about {
    max-width: 40rem;
    margin: 3rem 0 0;
  }

  .found a,
  .about a {
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .pages {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    margin-top: 2.5rem;
    font-size: 0.875rem;
    color: var(--ad-muted);
  }

  @media (max-width: 640px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.75rem 1rem;
    }

    .reading {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
