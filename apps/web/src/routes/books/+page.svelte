<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import EmptyState from '$components/common/EmptyState.svelte';
  import BookCard from '$components/books/BookCard.svelte';
  import ContinueReading from '$components/books/ContinueReading.svelte';
  import { GENRES } from '$lib/books';

  export let data;

  $: books = data.books;
  $: totalPages = Math.ceil(data.totalCount / data.pageSize);
  $: filtered = !!data.selectedGenre || !!data.searchQuery;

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

  {#if !filtered}<ContinueReading />{/if}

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
  }
</style>
